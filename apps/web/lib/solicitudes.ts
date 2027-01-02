import "server-only";
import { EMER_AUTO } from "./catalogo-auto-comun";
import type { PoolClient } from "pg";
import { CARA_NEG, LOGO_NEG } from "./foto-se-ve";
import { cfgSql, valor, valores } from "./config";
import { puedeEmpezarNuevo, sinParte, textoParte } from "./partes-vivas";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { slugCat } from "./directorio";
import { PAUSA_COT } from "./modulo-pausa";
import { horasTxt } from "./plazo-txt";
import { soloLectura } from "./vista-equipo";
import { askServicio, pidePlacaVin, respuestasDe, vehiculoTexto, type Pide, type Respuesta } from "./catalogo-sub";
import { cuentaActiva } from "./cuenta-activa";
import { cantidadEntrada, MEDIDA_RE, normalizarMedida, PRE_K, puedePre, rangoCot } from "./oficios-texto";
import { LLEGA, PUNTO_CASA, ZONA, type Zona } from "./zona-llega";
import { usd as money } from "./dinero-comun";
import { visitaContestada, rubroSol as rubroDe, SOL, esModoHogar, type RubroSol, admiteLlanta, admitePq, admitePz, clasesFlota, esModoAuto, flotaDe, formaPz, LL_PREF, MODOS_AUTO_SQL, TR_AVISO_NOTA, TR_CALLE, TR_DIAS, type Flota, type ModoAuto, LL_TOPE, piezaLlanta, PZ_COND, PZ_COND_ETIQ, PZ_DIAS, PZ_ESTADOS, PZ_FOTOS_MAX, PZ_GAR_MAX, PZ_LADOS, PZ_NOTA_MAX, PZ_PARTE_MAX, PZ_PIEZA, PZ_PRECIO_MAX, type PzCond, type PzEstado, type PzRespuesta } from "./solicitudes-comun";
import { direccionCita, entradaLugar, lugarCita, lugarDe, lugarMio, millasCasa, zonaNegocio, type DirVista, type EntradaLugar, type Lugar, type LugarVista } from "./lugar-auto";
import { ZONA_GRADOS } from "./punto";
import { DESTINO_VIVO, PRECIO_VALE, QUEDA_PRECIO } from "./fotos-privadas";
import { candadoEm, ponerRonda, SALIDA_EM, SIN_SOLTAR_DE_MAS, subioEm, techoEm, urgenciaConCita, vistoEm, type PrecioCambio, type VistoEm } from "./urgencia-ronda";
import { CONTROL_OK, CON_PRECIO_CATALOGO, SUBS_A_LA_VISTA, TIENE_SUB_A_LA_VISTA } from "./visible-publico";
import { atiendeEnDestino, ESTADO_DIR, ESTADO_TEXTO, SIN_PERMISO_AHI } from "./estado-cliente";
import { anotarEstados } from "./deposito-comun";
import { CASA_SIN_PUNTO as SIN_PUNTO_CASA } from "./zona-texto";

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
/* `directo`: no hubo a quién mandarla (o se llegó al tope del día) y la pantalla ofrece «LLAMA DIRECTO» (paraLlamarEm). */
/* `precio`: una urgencia que saldría más cara de lo que la persona vio. No se mandó nada: la pantalla enseña el rango de ahora y pregunta (lib/urgencia-ronda.ts). */
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; directo?: true; precio?: PrecioCambio };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, NUM = /^[PQEZ]-\d{1,10}$/;
/* Fechas en los dos idiomas (to_char de Postgres solo sabe inglés: «Fri 13 Nov» saldría en la pantalla en español). */
function fechaBi(iso: string | Date | null, tz: string, hora: boolean): Bi | null {
  if (!iso) return null;
  const d = new Date(iso), o: Intl.DateTimeFormatOptions = { timeZone: tz, weekday: "short", day: "numeric", month: "short", ...(hora ? { hour: "numeric", minute: "2-digit" } : {}) };
  const es = new Intl.DateTimeFormat("es-US", o).formatToParts(d), en = new Intl.DateTimeFormat("en-US", o).formatToParts(d), g = (P: Intl.DateTimeFormatPart[], t: string) => P.find((x) => x.type === t)?.value ?? "";
  const hEs = hora ? ` · ${g(es, "hour")}:${g(es, "minute")} ${g(en, "dayPeriod")}` : "", hEn = hora ? ` · ${g(en, "hour")}:${g(en, "minute")} ${g(en, "dayPeriod")}` : "";
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return { es: `${cap(g(es, "weekday").replace(".", ""))} ${g(es, "day")} ${g(es, "month").replace(".", "")}${hEs}`, en: `${g(en, "weekday")}, ${g(en, "month")} ${g(en, "day")}${hEn}` };
}
export const LUCES = ["ce", "bat", "temp", "abs", "oil", "tpms"];
export const AREAS = ["cocina", "bano", "sotano", "cuarto", "sala", "afuera", "toda"];
export const CUANDO = ["hoy", "sem", "nada"];
/* Qué servicios admiten pre-estimado: la regla común vive en lib/oficios-texto.ts (PRE_K y puedePre, sin server-only). */
export { PRE_K };
const TEL = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;

/* El plazo del presupuesto para el aviso al negocio (biz_pq: «responde en {horas}» / «reply within {hours}»). */
async function plazoPq() { const h = await valor("sol_pq_h"); return { horas: horasTxt(h, true), hours: horasTxt(h, false) }; }
/* C-2a · El plazo de una pieza para su aviso (biz_pz), de Configuración (sol_pz_h). */
async function plazoPz() { const h = await valor("sol_pz_h"); return { horas: horasTxt(h, true), hours: horasTxt(h, false) }; }

const CASA_SIN_PUNTO = no(SIN_PUNTO_CASA.es, SIN_PUNTO_CASA.en);
/* ── El vehículo o la casa de la persona, y que el negocio trabaje con ellos (lo mismo que el Booking) ── */
type CopiaPV = { placa: string | null; vin: string | null };
async function suyo(c: Q, userId: string, negocio: string, rubro: RubroSol, pideVeh: Pide = "req", z: number | null = null): Promise<Res<{ veh: { id: string; t: string; mi: number | null } | null; casa: { id: string; dir: string; tenure: string } | null; pv: CopiaPV }>> {
  const at = (await c.query<{ at: Record<string, unknown> | null; fv: string[] | null; name: string }>(`select category_attrs as at, filter_values as fv, name from businesses where id = $1`, [negocio])).rows[0];
  if (!at) return no("Ese negocio no existe.", "That business does not exist.");
  const sinPV: CopiaPV = { placa: null, vin: null };
  if (rubro === "auto") {
    const V = at.at?.veh as string[] | undefined, MK = at.at?.mk as string[] | undefined, noTrabaja = no(`${at.name} no trabaja con tu vehículo.`, `${at.name} does not work on your vehicle.`);
    // B3 · El perfil de la subcategoría del servicio puede pedir el vehículo como opcional o no pedirlo (si no lo pide, no se liga).
    const v = pideVeh === "no" ? undefined : (await c.query<{ id: string; t: string; y: string; md: string; size: string; make: string; mi: number | null; placa: string | null; vin: string | null }>(
      `select id::text, year::text as y, model as md, size, make, mileage as mi, plate as placa, vin from user_vehicles where user_id = $1 and removed_at is null order by is_default desc, created_at desc limit 1`, [userId])).rows[0];
    if (v) v.t = vehiculoTexto(v.y, v.make, v.md);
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
  const h = (await c.query<{ id: string; dir: string; tenure: string; zona: Zona }>(
    `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure, ${ZONA("b", PUNTO_CASA("a"))} as zona
       from user_homes h join user_addresses a on a.id = h.address_id join businesses b on b.id = $2
      where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId, negocio])).rows[0];
  if (!h) return no("Agrega tu casa.", "Add your home.");
  if (h.zona === "fuera") return no(`Tu casa queda fuera de la zona de ${at.name}.`, `Your home is outside ${at.name}'s area.`);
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
  const r = await laQueYaExiste(userId, f.clave, () => tx(async (c): Promise<Res<{ numero: string }>> => {
    // H-2 · Hogar cuenta sus topes: los candados van antes que cualquier lectura (el rubro del negocio no cambia).
    if (rubroDe((await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1`, [f.negocio])).rows[0]?.cat) === "hogar") await candadosHogar(c, userId, [f.negocio]);
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    const s = (await c.query<{ id: string; k: string; name: Bi; cat: string; city: string; bstatus: string; pausa: boolean; w: string | null }>(
      `select i.id::text, coalesce(i.svc_kind, 'fijo') as k, i.name, i.svc_attrs->>'w' as w, b.category_id as cat, b.city_id as city, b.status as bstatus, coalesce(b.modules_off, '{}'::jsonb) ? 'cot' as pausa from items i join businesses b on b.id = i.business_id
        where i.id = $1::bigint and i.business_id = $2 and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}`, [f.svc, f.negocio])).rows[0];
    if (!s || s.bstatus !== "active") return no("Ese servicio ya no está.", "That service is no longer available.");
    // 9n · Cotizaciones en pausa (Negocios 360° o el Catálogo por ciudad): el servidor no recibe la solicitud aunque la pantalla vieja siga abierta.
    if (s.pausa) return no(PAUSA_COT.es, PAUSA_COT.en);
    const rubro = rubroDe(s.cat);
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
    // CA-7a (P4) · Va a la dirección del cliente: lo que pide permiso lo pide también en su estado.
    const destino = u.casa ? { casa: u.casa.id } : lugar ? { texto: lugar.texto } : null;
    if (destino && !(await atiendeEnDestino(c, s.id, destino))) return no(SIN_PERMISO_AHI.es, SIN_PERMISO_AHI.en);
    // Uno abierto por servicio: si ya lo pediste y está esperando, se abre ese.
    const abierto = (await c.query<{ number: string }>(
      `select r.number from service_requests r join request_targets t on t.request_id = r.id where r.user_id = $1 and r.mode = 'pre' and r.status = 'sent' and t.item_id = $2::bigint`, [userId, s.id])).rows[0];
    if (abierto) return { ok: true, numero: abierto.number };
    // H-2 · Los topes de Hogar: los de la persona (los mismos de «hasta 3», contados juntos) y si ese negocio recibe hoy.
    if (rubro === "hogar") {
      const t = await topesHogar(c, userId) ?? await recibeHogar(c, f.negocio, s.id);
      if (t) return t;
    }
    numero = `P-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    const form = { clave: f.clave, svc: s.name, k: s.k, ...(rubro === "hogar" ? { origen: s.id } : {}), nota, luces, code: rubro === "auto" ? String(f.code ?? "").toUpperCase().replace(/[^A-Z0-9 ,]/g, "").slice(0, 20) || null : null, cuando, area,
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
  }));
  if (r.ok && biz && r.numero === numero) {
    const cl = (await db().query<{ n: string }>(`select nullif(first_name, '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" };
    await (await import("./avisos")).avisarNegocio(biz, "biz_preest", { cliente: cl, svc: svcN }, { href: `/panel/${biz}/hoy?det=sol:${r.numero}`, ref: ["request", r.numero] });
  }
  return r;
}

/* AUT-13 y AUT-15 · Lo que reabrirPresupuesto (HGR-20, más abajo) no cubre: la persona canceló, la cita o el apartado venció sin que el negocio contestara, y todo lo de una pieza o un
   pre-estimado. La memoria es la misma (closed_from, que usarPre y apartarPieza guardan también en el elegido): los demás vuelven a como estaban, quien no había contestado queda sin
   respuesta, y quien falló sale con closed_from «used». Si canceló la persona, el precio del elegido sigue ahí. Solo mientras alguna respuesta valga. Lo que nadie marcó («sinmarcar») no se
   reabre: pudo hacerse. Al mirar o en el barrido, para no depender de cada salida. skip locked: si se está usando en este momento, manda ese uso. */
async function reabrirCaidas(userId: string | null) {
  await db().query(
    `with v as (select r.id, (o.status = 'declined' or (o.status = 'cancelled' and (coalesce(o.cancelled_by, '') <> 'user' or o.cancel_reason = 'no_llego')) or (o.status = 'expired' and o.confirmed_at is null)) as fallo
                  from service_requests r join operations o on o.id = r.operation_id
                 where r.status = 'used' and (r.mode = 'pre' or r.mode in ${MODOS_AUTO_SQL}) and r.valid_until > now() ${userId ? "and r.user_id = $1" : ""}
                   and (o.status in ('declined', 'cancelled') or (o.status = 'expired' and o.status_detail is distinct from 'sinmarcar'))
                 order by r.id for update of r skip locked),
          w as (select v.id, v.fallo from v where exists (select 1 from request_targets t where t.request_id = v.id and t.closed_from in ('rng', 'see', 'ten', 'con')
                   and (t.status = 'closed' or (t.status = 'used' and not v.fallo)) and (t.reply->>'hasta' is null or (t.reply->>'hasta')::timestamptz > now()))),
          x as (update request_targets t set status = case when t.status = 'used' and w.fallo then 'closed' when t.closed_from = 'sent' then 'expired' else t.closed_from end,
                       closed_from = case when t.status = 'used' and w.fallo then 'used' end
                  from w where t.request_id = w.id and t.status in ('used', 'closed') and t.closed_from in ('sent', 'rng', 'see', 'ten', 'con') returning t.id)
     update service_requests r set status = 'answered', operation_id = null, updated_at = now() from w where r.id = w.id and (select count(*) from x) >= 0`, userId ? [userId] : []);
}

/* ── Vencer: lo que nadie contestó a tiempo (se llama al mirar la solicitud o el panel; barato: índice parcial) ── */
export async function vencerSolicitudes(f: { userId?: string; negocio?: string } = {}) {
  if (!f.negocio) await reabrirCaidas(f.userId ?? null);
  const L = (await db().query<{ id: string; number: string; uid: string; mode: string; rubro: string; biz: string; negocio: string }>(
    `with v as (update request_targets t set status = 'expired' from service_requests r
                where t.request_id = r.id and t.status = 'sent' and r.status in ('sent', 'answered') and (r.mode = 'pre' or r.mode in ${MODOS_AUTO_SQL}) and r.respond_by < now()
                  ${f.userId ? "and r.user_id = $1" : f.negocio ? "and t.business_id = $1" : ""}
                returning t.request_id, t.business_id)
     select r.id::text, r.number, r.user_id::text as uid, r.mode, r.rubro, v.business_id as biz, b.name as negocio from v join service_requests r on r.id = v.request_id join businesses b on b.id = v.business_id`,
    f.userId ? [f.userId] : f.negocio ? [f.negocio] : [])).rows;
  for (const x of L) {
    // La solicitud vence si nadie dio un precio (nadie contestó, o quien contestó dijo «no lo hacemos»); si alguno lo dio, sigue.
    const u = await db().query(`update service_requests set status = 'expired', updated_at = now() where id = $1::bigint and status in ('sent', 'answered') and not exists (select 1 from request_targets where request_id = $1::bigint and status in ('sent', 'rng', 'see', 'ten', 'con'))`, [x.id]);
    if (x.mode === "pre") await (await import("./avisos")).avisar(x.uid, "preest_exp", { negocio: x.negocio, num: x.number }, { href: `/pre/${x.number}`, ref: ["request", x.number] });
    // H-2 · «Hasta 3» que venció sin ningún precio: un solo aviso por solicitud (el de la fila que la cerró). AUT-17 · También en Auto: cotización, pieza y traslado.
    else if (u.rowCount) await (await import("./avisos")).avisar(x.uid, "pq_exp", { num: x.number }, { href: `/pre/${x.number}`, ref: ["request", x.number] });
  }
}

/* La cara del negocio en una lista: su logo y, si no lo puso, su primera foto (la misma regla que Hoy y Comunidad). Sin ninguna, el cuadro gris. */
const FOTO_NEG = CARA_NEG("b");

/* ── El negocio responde (pre y presupuesto) ── */
/* C-2a · pz: la respuesta de una pieza («ten», «con» o «no») con su precio exacto en centavos, condición, garantía en días y, con «con», los días. */
export type RespIn = { que: string; lo?: number; hi?: number; inc?: string[]; chg?: string[]; nota?: string; visita?: number | null; dias?: string | null; pz?: PzRespuesta | null };
export async function responderSolicitud(negocio: string, numero: string, actorId: string, f: RespIn, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await vencerSolicitudes({ negocio });
  // Una pieza se responde con su propia forma (ten / con / no); lo demás, con rango, «hay que verlo» o «no lo hacemos».
  const modo = (await db().query<{ mode: string }>(`select r.mode from service_requests r join request_targets t on t.request_id = r.id where t.business_id = $1 and r.number = $2`, [negocio, numero])).rows[0]?.mode;
  if (modo === "pz") return responderPieza(negocio, numero, actorId, f, alGuardar);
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
    const t = (await c.query<{ tid: string; rid: string; st: string; rst: string; mode: string; uid: string; negocio: string; vista: number | null }>(
      `select t.id::text as tid, r.id::text as rid, t.status as st, r.status as rst, r.mode, r.user_id::text as uid, b.name as negocio, t.shown_visit_cents as vista
         from request_targets t join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id
        where t.business_id = $1 and r.number = $2 for update of t, r`, [negocio, numero])).rows[0];
    if (!t || t.mode === "em" || t.mode === "pz") return no("Esa solicitud no existe.", "That request does not exist.");
    if (t.st === "expired") return no("Pasó el plazo para responder.", "The time to reply has passed.");
    if (t.st !== "sent" || !["sent", "answered"].includes(t.rst)) return no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");
    if (que !== "no") { const pn = await puedeEmpezarNuevo({ negocio, persona: t.uid }, c); if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, "negocio") }; } // Decisión DE · mandar un precio es empezar algo nuevo
    // H-2 · La visita no puede costar más que la que la persona vio al pedir; vacía, es esa misma. Queda escrita en la respuesta: es lo que se compara y lo que se cobra.
    const vis = visitaContestada(visita, t.vista);
    if (que !== "no" && !vis.ok) return t.vista === 0 ? no("El cliente vio «Sin cargo de visita» al pedirte el presupuesto: no puedes cobrarla.", "The customer saw “No visit charge” when they asked for the estimate: you cannot charge for it.")
      : no(`El cliente vio la visita a ${money(t.vista!)} al pedirte el presupuesto. Puedes bajarla, no subirla.`, `The customer saw the visit at ${money(t.vista!)} when they asked for the estimate. You can lower it, not raise it.`);
    const reply = que === "no" ? { nota } : { lo, hi, inc: lim(f.inc), chg: lim(f.chg), nota, visita: vis.visita, dias: f.dias ? String(f.dias).slice(0, 20) : null };
    // AUT-23 · Cada precio vale 7 días desde que se contestó (reply.hasta) y la solicitud sigue abierta mientras valga alguno (valid_until, el más lejano), como una pieza. Un «no lo hacemos» no trae nada que valga: no pone fecha.
    await c.query(`update request_targets set status = $2, answered_at = now(), answered_by = $4,
                     reply = case when $5::boolean then jsonb_set($3::jsonb, '{hasta}', to_jsonb(now() + interval '7 days')) else $3::jsonb end
                    where id = $1::bigint`, [t.tid, que, JSON.stringify(reply), actorId, que !== "no"]);
    await c.query(`update service_requests set status = 'answered', valid_until = case when $2::boolean then greatest(coalesce(valid_until, now()), now() + interval '7 days') else valid_until end, updated_at = now() where id = $1::bigint and status in ('sent', 'answered')`, [t.rid, que !== "no"]);
    aviso = { uid: t.uid, mode: t.mode, negocio: t.negocio };
    return { ok: true };
  });
  if (r.ok && aviso) {
    const a = aviso as { uid: string; mode: string; negocio: string };
    await (await import("./avisos")).avisar(a.uid, a.mode === "pq" ? "pq_resp" : a.mode === "tr" ? "tr_resp" : `preest_${que}`, { negocio: a.negocio, num: numero, rango: que === "no" ? "" : rangoCot(lo, hi) }, { href: `/pre/${numero}`, ref: ["request", numero] });
  }
  return r;
}

/* C-2a · El negocio responde una pieza: «ten» (la tengo), «con» (la consigo en N días) o «no» (no la tengo). La forma se revisa aquí con la regla
   única (formaPz, PZ_*) y otra vez en la base (request_targets_forma). Con «ten» y «con», el precio vale sol_pz_vale_h desde esta respuesta: la hora
   queda en la respuesta (hasta) y la solicitud sigue abierta mientras alguna valga (valid_until, la más lejana). */
const entero = (x: unknown): number => (typeof x === "number" ? x : typeof x === "string" && /^\d{1,9}$/.test(x) ? Number(x) : NaN);
async function responderPieza(negocio: string, numero: string, actorId: string, f: RespIn, alGuardar?: AlGuardar): Promise<Res> {
  const que = (PZ_ESTADOS as readonly string[]).includes(String(f?.que)) ? (f.que as PzEstado) : null;
  if (!que) return no("Elige qué le respondes: la tienes, la consigues o no la tienes.", "Choose your reply: you have it, you can get it or you do not have it.");
  const p = (f.pz && typeof f.pz === "object" ? f.pz : {}) as Record<string, unknown>;
  const nota = String(p.nota ?? f.nota ?? "").trim().replace(/\s+/g, " ");
  if ([...nota].length > PZ_NOTA_MAX) return no(`La nota, hasta ${PZ_NOTA_MAX} letras.`, `The note, up to ${PZ_NOTA_MAX} characters.`);
  if (TEL.test(nota)) return no("Sin teléfonos en la respuesta: el cliente te escribe por Mensajes.", "No phone numbers in the reply: the client writes through Messages.");
  let reply: PzRespuesta = { nota: nota || null };
  if (que !== "no") {
    const precio = entero(p.precio), gar = entero(p.gar), dias = entero(p.dias), cond = String(p.cond ?? "");
    if (!(Number.isInteger(precio) && precio >= 1 && precio <= PZ_PRECIO_MAX)) return no(`Pon el precio exacto (hasta ${money(PZ_PRECIO_MAX)}).`, `Enter the exact price (up to ${money(PZ_PRECIO_MAX)}).`);
    if (!(PZ_COND as readonly string[]).includes(cond)) return no("Elige si es nueva, usada o reconstruida.", "Choose new, used or remanufactured.");
    if (!(Number.isInteger(gar) && gar >= 0 && gar <= PZ_GAR_MAX)) return no(`La garantía, en días (0 a ${PZ_GAR_MAX}).`, `The warranty, in days (0 to ${PZ_GAR_MAX}).`);
    if (que === "con" && !(Number.isInteger(dias) && dias >= PZ_DIAS.min && dias <= PZ_DIAS.max)) return no(`¿En cuántos días la consigues? (${PZ_DIAS.min} a ${PZ_DIAS.max})`, `In how many days can you get it? (${PZ_DIAS.min} to ${PZ_DIAS.max})`);
    reply = { precio, cond: cond as PzCond, gar, ...(que === "con" ? { dias } : {}), nota: nota || null };
  }
  if (!formaPz(que, reply)) return no("Revisa tu respuesta.", "Check your reply.");
  let aviso: { uid: string; negocio: string } | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const t = (await c.query<{ tid: string; rid: string; st: string; rst: string; mode: string; uid: string; negocio: string }>(
      `select t.id::text as tid, r.id::text as rid, t.status as st, r.status as rst, r.mode, r.user_id::text as uid, b.name as negocio
         from request_targets t join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id
        where t.business_id = $1 and r.number = $2 for update of t, r`, [negocio, numero])).rows[0];
    if (!t || t.mode !== "pz") return no("Esa solicitud no existe.", "That request does not exist.");
    if (t.st === "expired") return no("Pasó el plazo para responder.", "The time to reply has passed.");
    if (t.st !== "sent" || !["sent", "answered"].includes(t.rst)) return no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");
    if (que !== "no") { const pn = await puedeEmpezarNuevo({ negocio, persona: t.uid }, c); if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, "negocio") }; } // Decisión DE · mandar un precio es empezar algo nuevo
    const vale = que !== "no";
    await c.query(`update request_targets set status = $2, answered_at = now(), answered_by = $4,
                     reply = case when $5::boolean then jsonb_set($3::jsonb, '{hasta}', to_jsonb(now() + make_interval(hours => ${cfgSql("sol_pz_vale_h")}))) else $3::jsonb end
                    where id = $1::bigint`, [t.tid, que, JSON.stringify(reply), actorId, vale]);
    await c.query(`update service_requests set status = 'answered', updated_at = now(),
                     valid_until = case when $2::boolean then greatest(coalesce(valid_until, now()), now() + make_interval(hours => ${cfgSql("sol_pz_vale_h")})) else valid_until end
                    where id = $1::bigint and status in ('sent', 'answered')`, [t.rid, vale]);
    aviso = { uid: t.uid, negocio: t.negocio };
    return { ok: true };
  });
  if (r.ok && aviso) {
    const a = aviso as { uid: string; negocio: string };
    await (await import("./avisos")).avisar(a.uid, "pz_resp", { negocio: a.negocio, num: numero }, { href: `/pre/${numero}`, ref: ["request", numero] });
  }
  return r;
}

/* ── La persona: cancelar, mandar otra vez ── */
/* H-1b (P3) · Lo que contestaron ya no vale: pasaron los 7 días de todos los precios (valid_until y, AUT-23, el de cada uno) y nadie reservó. La misma hora que miran usarPre y preVigente. Una pieza tiene la suya
   en cada respuesta (hasta) y una urgencia no se contesta con un rango: no entran. */
const RESPUESTA_VENCIDA = `((r.mode = 'pre' or r.mode in ${MODOS_AUTO_SQL}) and r.mode <> 'pz' and r.status = 'answered' and r.valid_until is not null and not ${QUEDA_PRECIO}
  and exists (select 1 from request_targets tv where tv.request_id = r.id and tv.status in ('rng', 'see')))`;
/* `visto`: en una urgencia, el rango nuevo que la persona acaba de aceptar. */
export async function solicitudCliente(userId: string, numero: string, que: "cancelar" | "reenviar", visto?: unknown): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await vencerSolicitudes({ userId });
  const r = await tx(async (c): Promise<Res & { biz?: string[]; mode?: string; svc?: { es: string; en: string }; cl?: string; mi?: Record<string, string> }> => {
    if (numero.startsWith("E-")) await candadoEm(c, userId); // antes que la fila: el orden de lib/urgencia-ronda.ts
    // H-2 · Hogar cuenta sus topes también al reenviar: sus candados (negocio, persona) van antes de bloquear la fila de la solicitud.
    if (que === "reenviar") {
      const h = (await c.query<{ rubro: string; mode: string; b: string[] }>(`select r.rubro, r.mode, array(select t.business_id from request_targets t where t.request_id = r.id) as b from service_requests r where r.user_id = $1 and r.number = $2`, [userId, numero])).rows[0];
      if (h?.rubro === "hogar" && esModoHogar(h.mode)) await candadosHogar(c, userId, h.b);
    }
    const s = (await c.query<{ id: string; st: string; mode: string; svc: string; svc_en: string; sub: string | null; item: string | null; cl: string | null; rubro: string; ek: string; lat: number | null; lng: number | null; lugar: string | null; casa: string | null; tomo: string | null; ciudad: string;
      origen: string | null; pieza: string | null; z: number | null; neg: string | null; ll: boolean; flota: unknown; tr_paso: boolean | null; vencida: boolean }>(`select r.id::text, r.status as st, r.mode, ${RESPUESTA_VENCIDA} as vencida, coalesce(r.form#>>'{svc,es}', '') as svc, coalesce(nullif(r.form#>>'{svc,en}', ''), r.form#>>'{svc,es}', '') as svc_en, nullif(u.first_name, '') as cl,
      r.subcategory_id as sub, (select t.item_id::text from request_targets t where t.request_id = r.id order by t.sort, t.id limit 1) as item, r.rubro, coalesce(r.form->>'ek', '') as ek, st_y(r.address_geom::geometry) as lat, st_x(r.address_geom::geometry) as lng, r.address_text as lugar, r.home_id::text as casa, (select b.name from businesses b where b.id = r.accepted_business_id) as tomo, r.city_id as ciudad,
      case when r.form->>'origen' ~ '^[0-9]{1,18}$' then r.form->>'origen' end as origen, r.form->>'pieza' as pieza,
      case when r.form->>'z' ~ '^[0-2]$' then (r.form->>'z')::int end as z, r.mode = 'pz' and r.form ? 'medida' as ll, r.form->'flota' as flota,
      case when r.form#>>'{tr,fecha}' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (r.form#>>'{tr,fecha}')::date < (select (now() at time zone ci.timezone)::date from cities ci where ci.id = r.city_id) end as tr_paso,
      (select i.business_id from items i where r.form->>'origen' ~ '^[0-9]{1,18}$' and i.id = (r.form->>'origen')::bigint) as neg
      from service_requests r join users u on u.id = r.user_id where r.user_id = $1 and r.number = $2 for update of r`, [userId, numero])).rows[0];
    if (!s) return no("Esa solicitud no existe.", "That request does not exist.");
    if (que === "cancelar") {
      if (s.mode === "em" && s.st === "taken" && s.tomo) return no(`${s.tomo} ya la tomó. Cancélala en tu visita.`, `${s.tomo} already took it. Cancel it from your visit.`);
      if (!["sent", "answered"].includes(s.st)) return no("Esta solicitud ya cambió.", "This request already changed.");
      await c.query(`update service_requests set status = 'cancelled', updated_at = now() where id = $1::bigint`, [s.id]);
      await c.query(`update request_targets set status = 'cancelled' where request_id = $1::bigint and status in ('sent', 'rng', 'see', 'ten', 'con')`, [s.id]);
      return { ok: true };
    }
    if (!(s.st === "expired" || s.vencida || (s.mode === "em" && s.st === "nobody"))) return no("Solo se manda otra vez lo que venció.", "Only an expired request can be sent again.");
    // A quién vuelve: a quien no contestó a tiempo y, si lo que venció fue la respuesta, también a quien la dio (quien dijo «no lo hacemos» no la recibe otra vez).
    const DESTINOS = s.vencida ? `(select request_id, business_id, case when status in ('sent', 'rng', 'see') then 'expired' else status end as status from request_targets) t` : `request_targets`;
    // Urgencia (Hogar o Auto, MOTOR_EM): cuenta para el tope del día y los candidatos se calculan otra vez (quien ya no cumple no recibe el aviso; entra
    // quien ahora sí). En Auto desde el punto de la solicitud; en Hogar desde la casa de la persona.
    const rEm = s.mode === "em" ? rubroEm(s.ek) : null;
    if (s.mode === "em" && rEm && rEm === s.rubro) {
      await c.query(`select pg_advisory_xact_lock(hashtext('em:' || $1::text))`, [userId]);
      if ((await c.query(`select 1 from service_requests where user_id = $1 and mode = 'em' and rubro = $2 and status = 'sent' and respond_by > now()`, [userId, rEm])).rowCount) return no("Ya tienes una urgencia buscando quién vaya.", "You already have an emergency looking for help.");
      if (await urgenciaConCita(c, userId, rEm)) return no("Ya tienes una urgencia con quien va en camino.", "You already have an emergency with someone on the way.");
      const tope = await valor("sol_em_dia");
      if ((await urgenciasHoy(c, userId, rEm)) >= tope) return topeDia(tope, rEm);
      const L = MOTOR_EM[rEm].lugar === "casa" ? await candEm(c, userId, s.ek, null, { rid: s.id, casa: s.casa })
        : s.lat != null && s.lng != null ? await candEm(c, userId, s.ek, { lat: Number(s.lat), lng: Number(s.lng), ciudad: s.ciudad }, { rid: s.id, casa: null }) : [];
      if (!L.length) return rEm === "auto" ? NADIE_AUTO : NADIE_HOGAR;
      const T = [await techoEm(c, s.id), vistoEm(visto)?.hi ?? null].filter((x) => x != null), sube = subioEm(L, T.length ? Math.max(...T) : null);
      if (sube) return subio(sube);
      await plazoEm(c, s.id, "sent");
      await c.query(`update service_requests set form = jsonb_set(form, '{re}', (case when jsonb_typeof(form->'re') = 'array' then form->'re' else '[]'::jsonb end) || to_jsonb(now())) where id = $1::bigint`, [s.id]);
      const B = await ponerRonda(c, s.id, L);
      const mi = await millasZona(c, B, MOTOR_EM[rEm].lugar === "casa" ? { casa: userId, id: s.casa } : s.lat != null && s.lng != null ? { lat: Number(s.lat), lng: Number(s.lng) } : null);
      return { ok: true, biz: B, mode: s.mode, svc: { es: s.svc, en: s.svc_en }, cl: s.cl ?? undefined, mi };
    }
    // Cotizar a hasta 3, piezas y traslados (MODOS_AUTO): el mismo candado por persona que al pedir («pq:»).
    if (esModoAuto(s.mode)) await c.query(`select pg_advisory_xact_lock(hashtext('pq:' || $1::text))`, [userId]);
    // Auto (cotización o pieza): lo mismo que al pedir. Interruptor global, una abierta por servicio (y por pieza), los topes de la persona (abiertas y
    // al día: el envío de nuevo cuenta en el día) y solo vuelven a recibirla los negocios que hoy siguen siendo candidatos (activos, cotizaciones sin
    // pausa, bajo su tope del día, plan y vehículo); si no queda ninguno, lo mismo que al pedir.
    let solo: string[] | null = null;
    const pqAuto = s.rubro === "auto" && esModoAuto(s.mode);
    let mi: Record<string, string> | undefined;
    if (pqAuto) {
      const pz = s.mode === "pz", modo = s.mode as ModoAuto;
      if ((await valor(pz ? "sol_pz" : "sol_pq_auto")) !== 1) return pz ? PZ_APAGADO : PQ_APAGADO;
      if (!s.origen || !s.neg) return pz ? SIN_TIENDA_PZ : SIN_TALLER;
      if (await abiertaDe(c, userId, modo, s.origen, pz ? s.pieza ?? "" : null, s.id)) return YA_ABIERTA;
      const T = await valores("sol_pq_abiertas", "sol_pq_dia"), cuenta = await cuentaPq(c, userId);
      if (cuenta.abiertas >= T.sol_pq_abiertas) return (pz ? topePzAbiertas : topePqAbiertas)(T.sol_pq_abiertas);
      if (cuenta.hoy >= T.sol_pq_dia) return (pz ? topePzDia : topePqDia)(T.sol_pq_dia);
      // C-2b · Los mismos candidatos que al pedir: un traslado, desde su origen (el de la solicitud); una flota, con sus clases (cambio 12).
      const origen = modo === "tr" ? (s.lat != null && s.lng != null ? { lat: Number(s.lat), lng: Number(s.lng), texto: s.lugar ?? "" } : null) : undefined;
      if (origen === null) return SIN_TALLER;
      // Un traslado: su fecha no pasó (hora de la ciudad, como al pedir) y el origen sigue dentro de la zona del negocio de la ficha (la regla de lugarDe).
      if (modo === "tr" && s.tr_paso !== false) return TR_FECHA_PASO;
      if (origen) { const zn = await zonaNegocio(c, s.neg, origen.lat, origen.lng); if (!zn.ok) return { ok: false, msg: zn.msg }; }
      const L = await candAuto(c, userId, s.neg, s.origen, pz ? (s.ll ? "llanta" : "pz") : "pq", s.z, { origen, clases: clasesFlota(flotaDe(s.flota)) });
      solo = L.map((x) => x.id);
      if (modo === "tr") mi = await millasZona(c, solo, origen ?? null);
      if (!(await c.query(`select 1 from ${DESTINOS} where request_id = $1::bigint and status = 'expired' and business_id = any($2::text[])`, [s.id, solo])).rowCount) return pz ? SIN_TIENDA_PZ : SIN_TALLER;
    }
    // H-2 · Hogar, igual que al pedir: interruptor («hasta 3»), una abierta de lo mismo, los topes de la persona y, de los negocios de antes, solo los que hoy podrían
    // recibirla (aptosHogar: servicio vivo, zona, plan, su tope del día). Una vieja sin servicio de origen se mira por el servicio de cada destino.
    const deHogar = s.rubro === "hogar" && esModoHogar(s.mode);
    if (deHogar) {
      if (s.mode === "pq" && (await valor(SOL.hogar.on)) !== 1) return PQ_APAGADO_HOGAR;
      if (s.mode === "pq" ? await abiertaHogar(c, userId, s.sub, s.origen ?? s.item, s.id)
        : (await c.query(`select 1 from service_requests r join request_targets t on t.request_id = r.id where r.user_id = $1 and r.mode = 'pre' and r.status = 'sent' and t.item_id = $2::bigint and r.id <> $3::bigint`, [userId, s.item, s.id])).rowCount) return YA_ABIERTA;
      const t = await topesHogar(c, userId);
      if (t) return t;
      solo = await aptosHogar(c, s.id);
    }
    // AUT-22 · Un pre-estimado vencido no se salta la pausa de cotizaciones del negocio: lo mismo que al pedirlo por primera vez.
    if (s.mode === "pre" && (await c.query(`select 1 from request_targets t join businesses b on b.id = t.business_id where t.request_id = $1::bigint and coalesce(b.modules_off, '{}'::jsonb) ? 'cot'`, [s.id])).rowCount) return no(PAUSA_COT.es, PAUSA_COT.en);
    // H-1b (P2) · Lo que venció no vuelve a un negocio que dejó de dar servicio; si no queda ninguno, lo dice y no cambia nada.
    const siguen = (await c.query<{ b: string }>(`select business_id as b from ${DESTINOS} where request_id = $1::bigint and status = 'expired' and not negocio_se_fue(business_id)`, [s.id])).rows.map((x) => x.b);
    solo = solo ? solo.filter((b) => siguen.includes(b)) : siguen;
    if (!solo.length) return no("Ya no está disponible. Puedes mandarla a otro negocio.", "It is no longer available. You can send it to another business.");
    // La vigencia empieza de cero con la respuesta nueva (responderSolicitud la pone solo si está vacía).
    await c.query(`update service_requests set status = 'sent', valid_until = null, respond_by = now() + case when mode = 'pz' then make_interval(hours => ${cfgSql("sol_pz_h")}) when mode = 'em' then make_interval(mins => ${cfgSql("sol_em_min")}) when mode = 'pre' then make_interval(hours => ${cfgSql("sol_pre_h")}) else make_interval(hours => ${cfgSql("sol_pq_h")}) end, updated_at = now(),
                     form = case when $2::boolean then jsonb_set(form, '{re}', (case when jsonb_typeof(form->'re') = 'array' then form->'re' else '[]'::jsonb end) || to_jsonb(now())) else form end where id = $1::bigint`, [s.id, pqAuto || deHogar]);
    // La respuesta que se va a pedir otra vez queda en la auditoría, entera, antes de limpiarla. Y quien quedó fuera del reenvío (se fue, en pausa o en su tope) se cierra con
    // su respuesta guardada: su rango viejo no puede volver a valer cuando conteste otro.
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after)
                   select 'user', $2::text, 'solicitud.reenviar', 'business', t.business_id, r.city_id,
                          jsonb_build_object('solicitud', r.number, 'estado', t.status, 'respuesta', t.reply, 'respondida', t.answered_at, 'por', t.answered_by), jsonb_build_object('solicitud', r.number, 'estado', 'sent')
                     from request_targets t join service_requests r on r.id = t.request_id
                    where t.request_id = $1::bigint and t.answered_at is not null and t.status in ('expired', 'sent', 'rng', 'see') and t.business_id = any($3::text[]) order by t.id`, [s.id, userId, solo]);
    if (s.vencida) await c.query(`update request_targets set status = 'expired' where request_id = $1::bigint and status in ('sent', 'rng', 'see') and business_id <> all($2::text[])`, [s.id, solo]);
    const B = (await c.query<{ b: string }>(`update request_targets set status = 'sent', notified_at = now(), reply = null, answered_at = null, answered_by = null where request_id = $1::bigint and status in ('expired', 'sent', 'rng', 'see') and business_id = any($2::text[]) returning business_id as b`, [s.id, solo])).rows.map((x) => x.b);
    return { ok: true, biz: B, mode: s.mode, svc: { es: s.svc, en: s.svc_en }, cl: s.cl ?? undefined, mi };
  });
  const millasDe: Record<string, string> = (r.ok && "mi" in r && r.mi) || {};
  if (r.ok && "biz" in r && r.biz?.length) for (const b of r.biz) await (await import("./avisos")).avisarNegocio(b, r.mode === "pq" ? "biz_pq" : r.mode === "tr" ? "biz_tr" : r.mode === "pz" ? "biz_pz" : r.mode === "em" ? "biz_em" : "biz_preest", { cliente: r.cl ?? { es: "Un cliente", en: "A customer" }, svc: r.svc ?? { es: "", en: "" }, que: r.svc ?? { es: "", en: "" }, mi: millasDe[b] ?? "—", ...(r.mode === "pq" || r.mode === "tr" ? await plazoPq() : r.mode === "pz" ? await plazoPz() : {}) }, { href: `/panel/${b}/hoy?det=sol:${numero}`, ref: ["request", numero] });
  return r.ok ? { ok: true } : r;
}

/* AUT-23 · ¿Venció el precio de ESE negocio? La solicitud entera, o solo el suyo mientras sigue vivo el de otro. La reserva vuelve entonces a la solicitud. */
export const precioVencido = (v: Pick<SolicitudVista, "vencida" | "destinos">, negocio: string) => v.vencida || v.destinos.some((d) => d.negocio.id === negocio && d.st === "expired");

/* ── Lo que ve la persona ── */
/* C-2a · La respuesta de una pieza tal como la ve la persona: «ten» (la tiene) o «con» (la consigue en N días), con su precio exacto en centavos,
   condición, garantía en días, hasta cuándo vale y si todavía se puede apartar (lo decide el servidor: vigente, de un destino vivo y la solicitud abierta). */
export type PiezaResp = { que: "ten" | "con"; precio: number; cond: PzCond; condTxt: Bi; gar: number; dias: number | null; nota: string | null; hasta: Bi | null; apartar: boolean };
export type Destino = { negocio: { id: string; nombre: string; telefono: string | null; foto: string | null; cara?: string | null /* logo o primera foto: la app nueva */; quien: string | null }; item: string | null; st: string;
  /* pre y pq: rango (lo, hi), qué incluye, días en texto; pz: precio, condición, garantía, días (número) y hasta cuándo vale (hasta). */
  reply: { lo?: number; hi?: number; inc?: string[]; chg?: string[]; nota?: string | null; visita?: number | null; dias?: string | number | null; precio?: number; cond?: string; gar?: number; hasta?: string } | null;
  at: string | null; diag: { id: string; name: Bi; cents: number; cred: boolean; alt: number; gratis: boolean; dep?: number /* HGR-40 · a $0, el depósito que lleva */ } | null; resp: number; precio: number | null;
  vive?: boolean | null; k?: string | null; // S-107 · ¿el servicio cotizado se reserva todavía? y su forma de cobrar (visitaDe)
  /* H-2 · Hogar «hasta 3»: lo que cobraba por la visita cuando la persona lo pidió (null = sin ese dato). */
  vista: number | null; dias: [number, number] | null; eta: number | null; recargo: number;
  /* C-2a · Millas desde el negocio hasta el lugar guardado de la persona (null sin lugar: «misma ciudad»). */
  millas: number | null; est?: number | null; // su nota pública, si ya tiene reseñas
  vale?: Bi | null; // AUT-23 · hasta cuándo vale este precio (rng y see)
  /* C-2a · pz: la respuesta de la pieza (null si no es «ten» ni «con»). */
  pz: PiezaResp | null;
  /* H-1b (P2) · Ese negocio dejó de dar servicio (negocio_se_fue) y lo suyo seguía abierto: «Ya no está disponible». */
  fue: boolean;
  /* HGR-20 · Lo eligió y dijo que no podía: ya no es opción. */
  solto: boolean };
export type SolicitudVista = {
  numero: string; mode: "pre" | "pq" | "em" | "pz" | "tr"; rubro: "auto" | "hogar"; st: string; enviada: string; enviadaBi?: Bi | null /* con su día */; vence: Bi | null; valida: Bi | null; svc: Bi; k: string;
  /* 9n-6 · El plazo de Configuración de este tipo (pre y pq en horas, em en minutos): «Nadie respondió en 48 h», «Nadie aceptó en 15 minutos». */
  plazo: number;
  form: { nota: string; luces: string[]; code: string | null; cuando: string; area: string | null; marca: string | null; edad: string | null; veh: { t: string; mi: number | null } | null; casa: { dir: string } | null; areas?: string[]; medidas?: string | null; acceso?: string | null; ek?: string | null;
    /* B3 · respuestas a las preguntas del servicio y «va por seguro» (null = no se preguntó); placa y VIN: la copia guardada al pedirla (solo si el perfil los pide); la persona siempre ve los suyos, el negocio solo mientras su destino sigue vivo. */
    resp?: Respuesta[]; seguro?: boolean | null; placa?: string | null; vin?: string | null;
    /* Urgencia de Auto: el destino del remolque (texto corto, sin teléfonos), de su columna (service_requests.tow_dest). */
    dest?: string | null;
    /* C-2a · pz: qué pieza, número de parte y lado (PZ_LADOS; su etiqueta en PZ_LADO_ETIQ). El VIN, de su columna (vin). */
    pieza?: string | null; parte?: string | null; lado?: string | null;
    /* C-2b · Llantas por medida: la medida, cuántas y la preferencia (LL_PREF); null si no es de llantas. El precio de cada respuesta es POR LLANTA. */
    llanta?: { medida: string; n: number; pref: string } | null;
    /* C-2b · Traslado (tr): la fecha deseada (AAAA-MM-DD), si enciende y si rueda; null si no es un traslado. Los dos lugares NO van aquí: la persona los
       ve en «lugar» (lugarMio: origen y destino) y el negocio en «lugar» del panel (lugarCita: zonas y millas; exacto con la cita confirmada). */
    tr?: { fecha: string; enc: boolean; rueda: boolean } | null;
    /* C-2b · Flota (perfil 30): cuántos vehículos, de qué clases y cada cuánto (flotaDe); null si no es de flota. */
    flota?: Flota | null };
  linea911: Bi;
  /* Auto: dónde está el carro (la persona dueña lo ve completo; lugarMio). */
  lugar?: Lugar | null;
  fotos: string[]; destinos: Destino[]; otros: { id: string; nombre: string; foto: string | null; meta: string }[]; cita: string | null;
  /* C-2a · La cerró el equipo de To'Latino (no la persona): la clave del motivo de la lista cerrada (MOTIVOS_CIERRE, lib/admin-cotizaciones-comun.ts). */
  cierre: { por: "equipo"; motivo: string | null } | null;
  /* H-1b · Una urgencia que nadie aceptó: a quién más llamar (paraLlamarDe); vacío en lo demás. */
  llamar: ParaLlamar[];
  /* H-1b (P3) · Le contestaron y pasaron los 7 días sin reservar: ya no se reserva con eso; se pide otra vez (solicitudCliente «reenviar»). */
  vencida: boolean;
  /* H-1b (P2) · La dirección de su categoría (/c/…), para buscar otro negocio cuando el que tenía la solicitud ya no está. */
  categoria: string;
};
/* C-2b · La forma de llanta guardada en form (medida, n, pref), validada al leer; null si no es una pregunta de llantas. */
function trDe(f: Record<string, unknown>): { fecha: string; enc: boolean; rueda: boolean } | null {
  const t = f.tr && typeof f.tr === "object" ? (f.tr as Record<string, unknown>) : null;
  return t && typeof t.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.fecha) && typeof t.enc === "boolean" && typeof t.rueda === "boolean" ? { fecha: t.fecha, enc: t.enc, rueda: t.rueda } : null;
}
function llantaDe(f: Record<string, unknown>): { medida: string; n: number; pref: string } | null {
  const medida = typeof f.medida === "string" && MEDIDA_RE.test(f.medida) ? f.medida : null, n = f.n, pref = String(f.pref ?? "");
  return medida && typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= LL_TOPE && (LL_PREF as readonly string[]).includes(pref) ? { medida, n, pref } : null;
}
const cierreDe = (st: string, c: unknown): SolicitudVista["cierre"] => {
  const x = c && typeof c === "object" ? (c as Record<string, unknown>) : null;
  return st === "cancelled" && x?.por === "equipo" ? { por: "equipo", motivo: typeof x.motivo === "string" ? x.motivo : null } : null;
};
export async function solicitudVista(userId: string, numero: string): Promise<SolicitudVista | null> {
  if (!NUM.test(numero)) return null;
  await vencerSolicitudes({ userId });
  await vencerEmergencias({ userId });
  const s = (await db().query<{ id: string; mode: SolicitudVista["mode"]; rubro: SolicitudVista["rubro"]; st: string; enviada: string; creada: Date; vence: Date | null; valida: Date | null; tz: string; casaId: string | null; form: Record<string, unknown>; cat: string; cat_es: string; city: string; cita: string | null;
    resp: Respuesta[] | null; placa: string | null; vin: string | null; dest: string | null; vencida: boolean }>(
    `select r.home_id::text as "casaId", r.id::text, r.mode, r.rubro, r.status as st, ${RESPUESTA_VENCIDA} as vencida, to_char(r.created_at at time zone c.timezone, 'FMHH12:MI AM') as enviada, r.created_at as creada,
            r.respond_by as vence, r.valid_until as valida, c.timezone as tz, r.form, r.category_id as cat, k.name->>'es' as cat_es, r.city_id as city,
            r.customer_answers as resp, r.customer_plate as placa, r.customer_vin as vin, r.tow_dest as dest,
            (select number from operations where id = r.operation_id) as cita
       from service_requests r join cities c on c.id = r.city_id join categories k on k.id = r.category_id where r.user_id = $1 and r.number = $2`, [userId, numero])).rows[0];
  if (!s) return null;
  const abierta = ["sent", "answered", "expired", "nobody"].includes(s.st);
  const D = (await db().query<Destino & { bid: string; svc: Bi }>(
    `with lg as (${lugarGuardado("$2")})
     select jsonb_build_object('id', b.id, 'nombre', b.name, 'telefono', b.phone, 'foto', ${LOGO_NEG("b")}, 'cara', ${FOTO_NEG},
              'quien', (select display_name from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active' limit 1)) as negocio,
            t.item_id::text as item, t.status as st, t.reply, to_char(t.answered_at at time zone zona_negocio(b.id), 'FMHH12:MI AM') as at, i.svc_kind as k, i.name as svc,
            t.status in ('sent', 'rng', 'see', 'ten', 'con', 'expired') and negocio_se_fue(b.id) as fue, coalesce(t.closed_from = 'used', false) as solto,
            (select jsonb_build_object('id', d.id::text, 'name', d.name, 'cents', d.price_cents, 'cred', d.price_cents > 0, 'gratis', coalesce(d.is_free, false), 'alt', case when d.price_cents = 0 and not coalesce(d.is_free, false) then coalesce(entero_o_nulo(d.svc_attrs->>'alt'), 0) else 0 end) from items d
              where d.business_id = b.id and d.module = 'svc' and d.removed_at is null and d.sell and d.status = 'live' and d.svc_kind in ('diag', 'visita') and ${CONTROL_OK("d")} and ${CON_PRECIO_CATALOGO("d")} order by d.price_cents limit 1) as diag,
            coalesce((select response_min from booking_policies where business_id = b.id), 30) as resp, s0.precio, t.shown_visit_cents as vista,
            i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")} as vive,
            case when i.svc_attrs ? 'days' then array[(i.svc_attrs->'days'->>0)::int, (i.svc_attrs->'days'->>1)::int] end as dias,
            (select emergency_eta_min from trade_settings where business_id = b.id) as eta, case when s0.precio = i.price_cents then coalesce((i.svc_attrs->>'sur')::int, 0) else 0 end as recargo,
            -- C-2a · Las millas que ve la persona: desde el punto público del negocio hasta su lugar guardado (sin lugar, sin millas).
            (select round((ST_Distance(l.geo, b.geo_publico) / 1609.344)::numeric, 1)::float from lg l where b.geo_publico is not null) as millas,
            (select ${ESTRELLA} from business_stats_cache st where st.business_id = b.id) as est
       from request_targets t join businesses b on b.id = t.business_id left join items i on i.id = t.item_id
       -- Una urgencia ya tomada: el precio con el que nació la visita. Mientras se busca, el que vio al pedir: es lo más que puede pagar (si el negocio lo baja, nace con el más bajo). Lo demás, el del servicio; el recargo solo se nombra si es parte de ese precio.
       cross join lateral (select case when $3::boolean and t.status in ('sent', 'taken') then coalesce(entero_o_nulo((select o.details#>>'{emer,salida}' from service_requests r join operations o on o.id = r.operation_id where r.id = t.request_id and r.accepted_business_id = t.business_id))::int, t.precio_visto_cents, i.price_cents) else i.price_cents end as precio) s0
      where t.request_id = $1::bigint order by t.sort, t.id`, [s.id, userId, s.mode === "em"])).rows;
  // HGR-40 (24 dic) · Una visita o un diagnóstico a $0 que no está marcado «Gratis» puede llevar depósito: el mismo que ve y paga al reservar (depositoDe, con sus reglas y los topes de su casa).
  for (const d of D) if (d.st === "see" && d.diag && !d.diag.cents && !d.diag.gratis && !d.fue) {
    const { depositoDe } = await import("./total-servicio"), op = await (await import("./oficios-publico")).oficiosPublico(d.negocio.id, userId), v = op?.servicios.find((x) => x.id === d.diag!.id);
    d.diag.dep = op && v ? depositoDe(op.pol, v, 0, (op.rubro === "hogar" ? (op.casas.find((x) => x.id === s.casaId) ?? op.casas.find((x) => x.def) ?? op.casas[0])?.topes : null) ?? op.topes) : 0;
  }
  const f = s.form as Record<string, never>;
  const fotos = (await db().query<{ url: string }>(`select url from media where owner_kind = 'request' and owner_id = $1 and status = 'visible' order by sort`, [s.id])).rows.map((x) => x.url);
  // «No lo hacen» o sin respuesta: otros negocios de la ciudad que sí lo hacen (Pro primero, con servicios de estimado). H-1b (P3) · «Sí lo hacen» = tienen la
  // subcategoría del servicio que pidió (o, si ese servicio no la dice, alguna de las del negocio al que se lo pidió) y su zona llega a la casa o al carro.
  // Una casa ligada que no se pudo ubicar no cuenta como dentro; una solicitud sin casa ligada, como la de Auto, los de la ciudad.
  // Una pieza: la pantalla ofrece preguntar otra vez (los negocios de piezas salen de candidatosPz), no los servicios de estimado.
  const otros = s.mode !== "pz" && D.every((d) => ["no", "expired"].includes(d.st) || d.solto || (abierta && d.fue)) ? (await db().query<{ id: string; nombre: string; foto: string | null; meta: string }>(
    `with pide as (select coalesce(nullif(array_agg(distinct item_subcategoria(t.item_id)) filter (where item_subcategoria(t.item_id) is not null), '{}'),
                                    (select array_agg(distinct x) from request_targets t2 join businesses b2 on b2.id = t2.business_id cross join lateral unnest(${SUBS_A_LA_VISTA("b2")}) x where t2.request_id = $5::bigint)) as subs
                      from request_targets t where t.request_id = $5::bigint),
          donde as (select r.rubro, r.home_id is null as sin_casa, coalesce(r.address_geom, (select ${PUNTO_CASA("a")} from user_homes h join user_addresses a on a.id = h.address_id where h.id = r.home_id and h.user_id = r.user_id)) as g from service_requests r where r.id = $5::bigint)
     select b.id, b.name as nombre, ${FOTO_NEG} as foto, coalesce(case when b.works_from_home then null else b.address end, '') as meta
       from pide, donde, businesses b left join business_stats_cache st on st.business_id = b.id
      where b.category_id = $1 and b.city_id = $2 and b.status = 'active' and not (b.id = any($3::text[])) and ${TIENE_SUB_A_LA_VISTA("b", "pide.subs")} and ${SIN_CIERRE}
        and case when donde.g is null then donde.rubro = 'auto' or donde.sin_casa else ${LLEGA("b", "donde.g")} end
        and exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.svc_kind = any($4::text[]) and (i.subcategory_id is null or i.subcategory_id = any(pide.subs)) and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")})
      order by (coalesce(st.plan, 'free') = 'pro') desc, b.name limit 3`, [s.cat, s.city, D.map((d) => d.negocio.id), PRE_K[s.rubro], s.id])).rows : [];
  const P = await valores("sol_pre_h", "sol_pq_h", "sol_em_min", "sol_pz_h");
  // pz · Se puede apartar con una respuesta «ten» o «con» cuyo precio vale todavía, con la solicitud abierta (la misma regla que apartarPieza).
  const pzDe = (d: Destino): PiezaResp | null => {
    const x = d.reply;
    if (s.mode !== "pz" || (d.st !== "ten" && d.st !== "con") || !x || typeof x.precio !== "number") return null;
    const cond = (PZ_COND as readonly string[]).includes(String(x.cond)) ? (x.cond as PzCond) : "nueva";
    const hasta = x.hasta ? new Date(x.hasta) : null;
    return { que: d.st, precio: x.precio, cond, condTxt: PZ_COND_ETIQ[cond], gar: Number(x.gar ?? 0), dias: d.st === "con" && typeof x.dias === "number" ? x.dias : null, nota: x.nota ?? null,
      hasta: hasta ? fechaBi(hasta, s.tz, true) : null, apartar: s.st === "answered" && !d.fue && !!hasta && hasta.getTime() > Date.now() };
  };
  // AUT-23 · Hasta cuándo vale cada precio. El que ya venció, con la solicitud abierta por otro, sale como vencido: no se compara ni se reserva.
  const valeDe = (d: Destino): Pick<Destino, "st" | "vale"> => { const h = d.reply?.hasta ? new Date(d.reply.hasta) : s.valida;
    if ((d.st !== "rng" && d.st !== "see") || !h) return { st: d.st, vale: null };
    return { st: s.st === "answered" && !s.vencida && h.getTime() <= Date.now() ? "expired" : d.st, vale: fechaBi(h, s.tz, false) }; };
  return { numero, mode: s.mode, rubro: s.rubro, st: s.st, vencida: s.vencida, enviada: s.enviada, enviadaBi: fechaBi(s.creada, s.tz, true), plazo: s.mode === "em" ? P.sol_em_min : s.mode === "pz" ? P.sol_pz_h : s.mode === "pre" ? P.sol_pre_h : P.sol_pq_h, vence: fechaBi(s.vence, s.tz, true), valida: fechaBi(s.valida, s.tz, false), svc: (f.svc as unknown as Bi) ?? { es: "", en: "" }, k: String(f.k ?? ""),
    form: { nota: String(f.nota ?? ""), luces: (f.luces as unknown as string[]) ?? [], code: (f.code as unknown as string) ?? null, cuando: String(f.cuando ?? "sem"), area: (f.area as unknown as string) ?? null, marca: (f.marca as unknown as string) ?? null, edad: (f.edad as unknown as string) ?? null,
      veh: (f.veh as unknown as { t: string; mi: number | null }) ?? null, casa: (f.casa as unknown as { dir: string }) ?? null, areas: (f.areas as unknown as string[]) ?? [], medidas: (f.medidas as unknown as string) ?? null, acceso: (f.acceso as unknown as string) ?? null, ek: (f.ek as unknown as string) ?? null,
      resp: s.resp ?? [], seguro: typeof f.seguro === "boolean" ? f.seguro : null, placa: s.placa, vin: s.vin, dest: s.dest,
      pieza: (f.pieza as unknown as string) ?? null, parte: (f.parte as unknown as string) ?? null, lado: (f.lado as unknown as string) ?? null, llanta: llantaDe(f), tr: trDe(f), flota: flotaDe(f.flota) },
    linea911: s.rubro === "auto" && s.mode === "em" ? LINE911_AUTO : LINE911,
    lugar: s.rubro === "auto" ? await lugarMio(db(), userId, { solicitudId: s.id }) : null,
    fotos, destinos: D.map(({ bid: _b, svc: _s, ...d }) => ({ ...d, ...valeDe(d), pz: pzDe(d), fue: abierta && d.fue })), otros, cita: s.cita, cierre: cierreDe(s.st, f.cierre),
    llamar: s.mode === "em" && s.st === "nobody" ? await paraLlamarDe(userId, numero) : [], categoria: slugCat(s.cat_es) };
}

/* ── El panel: las que esperan respuesta (Hoy) y el detalle ── */
/* pieza: qué pieza pregunta la persona (pz; null en lo demás o sin el destino vivo). */
export type SolFila = { numero: string; mode: string; quien: string; svc: Bi; st: string; hace: number; vence: Bi; veh: string | null; pieza: string | null; n?: number | null; vista?: number | null; // vista · H-2: la visita que vio el cliente al pedirlo (en el detalle)
  hogar: boolean; millas: number | null }; // la solicitud es para una casa: en la lista, solo las millas de su zona (millasCasa)
export async function solicitudesPanel(negocio: string): Promise<SolFila[]> {
  await vencerSolicitudes({ negocio });
  return (await db().query<Omit<SolFila, "vence"> & { vence: Date; tz: string }>(
    `select /* pantalla */ r.number as numero, r.mode, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien, r.form->'svc' as svc, t.status as st,
            floor(extract(epoch from now() - t.notified_at) / 60)::int as hace, r.respond_by as vence, ci.timezone as tz,
            r.form#>>'{veh,t}' as veh, coalesce(r.form#>'{casa}' <> 'null'::jsonb, false) as hogar, ${millasCasa(1)} as millas, r.form->>'pieza' as pieza,
            case when r.form ? 'medida' and r.form->>'n' ~ '^[1-6]$' then (r.form->>'n')::int end as n -- E-3 · cuántas llantas (solo en una pieza por medida)
       from request_targets t join service_requests r on r.id = t.request_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id
      where t.business_id = $1 and t.status = 'sent' and ${DESTINO_VIVO} and (r.mode = 'pre' or r.mode in ${MODOS_AUTO_SQL}) order by r.respond_by limit 30`, [negocio])).rows
    .map(({ tz, vence, ...x }) => ({ ...x, vence: fechaBi(vence, tz, true)! }));
}
/* Auto C1 · lugar: dónde está el carro de un pre-estimado a domicilio, por lugarCita (zona aproximada y millas; exacto solo con la cita confirmada de
   este negocio y fuera de la vista del equipo). null = no es a domicilio.
   C-2a (19 dic) · Lo de la persona (nombre, vehículo, nota, respuestas, «va por seguro», fotos, placa y VIN) sale SOLO mientras el destino de este negocio
   sigue vivo (DESTINO_VIVO, lib/fotos-privadas.ts, la misma regla que sus fotos): el aviso sin responder dentro de su plazo, la respuesta mientras su
   precio vale, o el elegido (su cita o su apartado ya lo tiene). Un destino cerrado, vencido, cancelado o que dijo «no lo hacemos» ve el estado, el
   número, la fecha y su propia respuesta; nada de la persona. Vale para todos los rubros (es la misma función). La vista del equipo (solo lectura) ve lo
   mismo que el negocio, sin placa, VIN ni respuestas libres. */
export type SolPanel = SolFila & { form: SolicitudVista["form"]; fotos: string[]; reply: Destino["reply"]; otros: number; lugar: LugarVista | null; casa: DirVista | null; vivo: boolean; pideDep: boolean /* HGR-40 · el negocio pide depósito */ };
export async function solicitudPanel(negocio: string, numero: string): Promise<SolPanel | null> {
  if (!NUM.test(numero)) return null;
  await vencerSolicitudes({ negocio });
  const r = (await db().query<Omit<SolFila, "vence"> & { vence: Date; tz: string; id: string; form: Record<string, unknown> | null; reply: Destino["reply"]; otros: number; resp: Respuesta[] | null; placa: string | null; vin: string | null; vivo: boolean; pideDep: boolean }>(
    `select /* pantalla */ r.id::text, r.number as numero, r.mode, case when x.vivo then coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') else '' end as quien, r.form->'svc' as svc, t.status as st,
            floor(extract(epoch from now() - t.notified_at) / 60)::int as hace, r.respond_by as vence, ci.timezone as tz,
            case when x.vivo then r.form#>>'{veh,t}' end as veh, x.vivo and coalesce(r.form#>'{casa}' <> 'null'::jsonb, false) as hogar, null::float8 as millas, case when x.vivo then r.form->>'pieza' end as pieza, case when x.vivo then r.form - 'casa' - 'acceso' end as form, t.reply, t.shown_visit_cents as vista, coalesce((select bp.deposit_cents > 0 and (cardinality(bp.deposit_kinds) = 0 or 'pres' = any(bp.deposit_kinds)) from booking_policies bp where bp.business_id = t.business_id), false) as "pideDep", (select count(*)::int - 1 from request_targets x2 where x2.request_id = r.id) as otros,
            case when x.vivo then r.customer_answers end as resp, x.vivo,
            -- La copia de placa y VIN (solo existe si el perfil la pide) para el negocio con el destino vivo, y nunca en la vista del equipo.
            case when x.vivo and not $3::boolean then r.customer_plate end as placa,
            case when x.vivo and not $3::boolean then r.customer_vin end as vin
       from request_targets t join service_requests r on r.id = t.request_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id
       cross join lateral (select ${DESTINO_VIVO} as vivo) x
      where t.business_id = $1 and r.number = $2 and (r.mode = 'pre' or r.mode in ${MODOS_AUTO_SQL})`, [negocio, numero, soloLectura()])).rows[0];
  if (!r) return null;
  // 9n-23 · En la vista del equipo (solo lectura) mirarla no la marca vista por el negocio.
  if (!soloLectura()) await db().query(`update request_targets set seen_at = coalesce(seen_at, now()) where business_id = $1 and request_id = $2::bigint`, [negocio, r.id]);
  const f = (r.form ?? {}) as Record<string, never>;
  const fotos = r.vivo ? (await db().query<{ url: string }>(`select url from media where owner_kind = 'request' and owner_id = $1 and status = 'visible' order by sort, id`, [r.id])).rows.map((x) => x.url) : [];
  // C-2b · Un traslado: la zona del origen, la del destino y las millas (lugarCita; exacto solo con la cita confirmada).
  const lugar = (r.mode === "pre" || r.mode === "tr") && r.vivo ? await lugarCita(db(), { negocio, solicitudId: r.id }) : null;
  // La casa de una solicitud de Hogar, por la misma regla (direccionCita): la zona y las millas; la dirección, con la cita confirmada de este negocio.
  const casa = r.hogar ? await direccionCita(db(), { negocio, solicitudId: r.id }) : null;
  const { id: _i, form: _f, tz, vence, resp, placa, vin, ...rest } = r;
  return { ...rest, pideDep: r.pideDep && (await cuentaActiva(negocio)), vence: fechaBi(vence, tz, true)!, fotos, lugar, casa, millas: casa?.millas ?? null, form: { nota: String(f.nota ?? ""), luces: (f.luces as unknown as string[]) ?? [], code: (f.code as unknown as string) ?? null, cuando: String(f.cuando ?? "sem"), area: (f.area as unknown as string) ?? null, marca: (f.marca as unknown as string) ?? null, edad: (f.edad as unknown as string) ?? null,
    veh: (f.veh as unknown as { t: string; mi: number | null }) ?? null, casa: null,
    // H-2 · «Hasta 3» de Hogar: dónde es y las medidas (texto de la persona: en la vista del equipo no sale, como sus respuestas).
    areas: ((f.areas as unknown as string[]) ?? []).filter((x) => AREAS_PQ.includes(x)), medidas: soloLectura() ? null : (f.medidas as unknown as string) ?? null,
    // 9n-23 · En la vista del equipo (solo lectura) las respuestas libres no salen, como la nota privada.
    resp: soloLectura() ? [] : resp ?? [], seguro: typeof f.seguro === "boolean" ? f.seguro : null, placa, vin,
    pieza: (f.pieza as unknown as string) ?? null, parte: (f.parte as unknown as string) ?? null, lado: (f.lado as unknown as string) ?? null, llanta: llantaDe(f), tr: trDe(f), flota: flotaDe(f.flota) } };
}

/* C-2a · «Respondidas» del panel: lo que este negocio ya contestó (pre-estimados, cotizaciones y piezas), lo más nuevo primero, por cursor
   (answered_at, id) con su índice (request_targets_respondidas_idx). Sale SOLO de las filas de destino de ese negocio. Estado: «vista» (la persona la
   tiene para comparar), «elegida», «vencida» o «cerrada» (respondió que no, eligió otro, canceló o pasó el plazo). El nombre de la persona, solo con el
   destino vivo (DESTINO_VIVO). */
export type EstadoRespondida = "vista" | "elegida" | "vencida" | "cerrada" | "no"; // E-3 · «no»: el negocio dijo que no (C-2a (7))
export type SolRespondida = { numero: string; mode: string; rubro: string; svc: Bi; st: string; estado: EstadoRespondida; quien: string; at: Bi; reply: Destino["reply"] | null };
export const RESPONDIDAS_POR_PAGINA = 5;
export async function solicitudesRespondidas(negocio: string, cursor: string | null = null): Promise<{ filas: SolRespondida[]; sigue: string | null }> {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)\|(\d{1,18})$/.exec(String(cursor ?? ""));
  await vencerSolicitudes({ negocio });
  const L = (await db().query<Omit<SolRespondida, "at"> & { id: string; iso: string; tz: string; ans: Date }>(
    `select /* pantalla */ t.id::text, r.number as numero, r.mode, r.rubro, r.form->'svc' as svc, t.status as st, t.reply, ci.timezone as tz, t.answered_at as ans,
            to_char(t.answered_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as iso,
            case when t.status = 'used' then 'elegida'
                 when t.status = 'no' and r.status not in ('cancelled', 'used', 'taken') then 'no'
                 when t.status in ('no', 'closed', 'lost', 'cancelled') or r.status in ('cancelled', 'used', 'taken') then 'cerrada'
                 when t.status = 'expired' or r.status = 'expired' or (r.status = 'answered' and r.valid_until <= now())
                      or (t.status in ('rng', 'see', 'ten', 'con') and (t.reply->>'hasta')::timestamptz <= now()) then 'vencida'
                 else 'vista' end as estado,
            case when ${DESTINO_VIVO} then coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') else '' end as quien
       from request_targets t join service_requests r on r.id = t.request_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id
      where t.business_id = $1 and t.answered_at is not null and (r.mode = 'pre' or r.mode in ${MODOS_AUTO_SQL})
        and ($2::timestamptz is null or (t.answered_at, t.id) < ($2::timestamptz, $3::bigint))
      order by t.answered_at desc, t.id desc limit ${RESPONDIDAS_POR_PAGINA + 1}`, [negocio, m ? m[1] : null, m ? m[2] : null])).rows;
  const filas = L.slice(0, RESPONDIDAS_POR_PAGINA);
  const u = filas[filas.length - 1];
  return { filas: filas.map(({ id: _i, iso: _s, tz, ans, ...x }) => ({ ...x, at: fechaBi(ans, tz, true)! })), sigue: L.length > RESPONDIDAS_POR_PAGINA && u ? `${u.iso}|${u.id}` : null };
}

/* ── Reservar con el pre-estimado (lo llama el Booking dentro de su transacción): debe ser de la persona, de ese negocio,
   con rango o «hay que verlo», y vigente, y la cita es del servicio cotizado (o, con «hay que verlo», del diagnóstico o la visita de ese negocio).
   Marca la solicitud como usada y deja el rango en la cita. ── */
/* El servicio de la cita ($4) es el del destino cotizado, o con «hay que verlo» un diagnóstico o visita vivo del mismo negocio. */
const MISMO_SERVICIO = `(t.item_id = $4::bigint or (t.status = 'see' and exists (select 1 from items d where d.id = $4::bigint and d.business_id = t.business_id and d.module = 'svc'
  and d.svc_kind in ('diag', 'visita') and d.removed_at is null)))`;
/* H-2 · Lo que cuesta la visita de un presupuesto de Hogar reservado con el servicio cotizado ($4): lo que contestó el negocio; si no lo dijo, lo que se enseñó al pedir; en lo de antes de
   guardarlo, su precio de hoy. null en todo lo demás (Auto, pre-estimados, un diagnóstico aparte): esos cobran lo suyo. La comparación, el Booking y la cita usan este mismo número. */
const VISITA_COT = `case when r.mode = 'pq' and r.rubro = 'hogar' and t.item_id = $4::bigint then coalesce(case when t.reply->>'visita' ~ '^[0-9]{1,7}$' then (t.reply->>'visita')::int end,
  t.shown_visit_cents, (select ip.price_cents from items ip where ip.id = t.item_id and ${CONTROL_OK("ip")} and ${CON_PRECIO_CATALOGO("ip")})) end`;
/* Seguridad · S-107 · Y lo cotizado por el trabajo, si se reserva el servicio cotizado ($4): un precio, un rango, o «hay que verlo» (ver). null = nada vigente o sin precio. */
const COT = `case when t.item_id = $4::bigint and t.reply->>'lo' ~ '^[0-9]{1,8}$' and t.reply->>'hi' ~ '^[0-9]{1,8}$' then jsonb_build_object('lo', (t.reply->>'lo')::int, 'hi', (t.reply->>'hi')::int, 'ver', t.status = 'see') end`;
export type DeCot = { visita: number | null; cot: { lo: number; hi: number; ver: boolean } | null; casa: string | null /* HGR-60 · la casa que se cotizó */ };
export async function visitaDeCot(c: Q, userId: string | null, numero: unknown, negocio: string, svc: string): Promise<DeCot | null> {
  if (!userId || typeof numero !== "string" || !NUM.test(numero) || !/^\d{1,18}$/.test(String(svc))) return null;
  return (await c.query<DeCot>(`select ${VISITA_COT} as visita, ${COT} as cot, r.home_id::text as casa from service_requests r join request_targets t on t.request_id = r.id
    where r.user_id = $1 and r.number = $2 and t.business_id = $3 and ${PRECIO_VALE} and t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now()`, [userId, numero, negocio, svc])).rows[0] ?? null;
}
/* C-2b · Un traslado (tr) devuelve también su destino (lugar.dest) y tr = true: la cita toma origen y destino SOLO de la solicitud (cambio 9). */
export async function usarPre(c: PoolClient, userId: string, numero: string, negocio: string, svc: string): Promise<{ num: string; lo: number; hi: number; fotos: string[]; nota: string; lugar: Lugar | null; tr: boolean; visita: number | null; cot: DeCot["cot"] } | null> {
  if (!NUM.test(numero) || !/^\d{1,18}$/.test(String(svc))) return null;
  // Auto C1 · El lugar del carro de un pre-estimado a domicilio viaja a la cita (de la persona dueña: es la misma solicitud).
  const t = (await c.query<{ rid: string; tid: string; reply: { lo: number; hi: number }; nota: string; texto: string | null; ref: string | null; lat: number | null; lng: number | null; ciudad: string | null;
    mode: string; dt: string | null; dlat: number | null; dlng: number | null; visita: number | null; cot: DeCot["cot"] }>(
    `select r.id::text as rid, t.id::text as tid, t.reply, ${VISITA_COT} as visita, ${COT} as cot, coalesce(r.form->>'nota', '') as nota, r.address_text as texto, r.address_ref as ref,
            st_y(r.address_geom::geometry) as lat, st_x(r.address_geom::geometry) as lng, r.city_id as ciudad, r.mode,
            r.tow_dest as dt, st_y(r.dest_geom::geometry) as dlat, st_x(r.dest_geom::geometry) as dlng from service_requests r join request_targets t on t.request_id = r.id
      where r.user_id = $1 and r.number = $2 and t.business_id = $3 and ${PRECIO_VALE} and t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now() and ${MISMO_SERVICIO} for update of r, t`, [userId, numero, negocio, svc])).rows[0];
  if (!t) return null;
  await c.query(`update request_targets set closed_from = status, status = 'used' where id = $1::bigint`, [t.tid]);
  await c.query(`update service_requests set status = 'used', updated_at = now() where id = $1::bigint`, [t.rid]);
  // Presupuesto: los otros negocios se cierran (y se les avisa después).
  await c.query(`update request_targets set closed_from = status, status = 'closed' where request_id = $1::bigint and id <> $2::bigint and status in ('sent', 'rng', 'see')`, [t.rid, t.tid]);
  const fotos = (await c.query<{ url: string }>(`select url from media where owner_kind = 'request' and owner_id = $1 and status = 'visible' order by sort`, [t.rid])).rows.map((x) => x.url);
  const tr = t.mode === "tr";
  const dest = tr && t.dt != null && t.dlat != null && t.dlng != null ? { texto: t.dt, lat: Number(t.dlat), lng: Number(t.dlng) } : null;
  const lugar = t.texto != null && t.lat != null && t.lng != null ? { texto: t.texto, ref: t.ref, lat: Number(t.lat), lng: Number(t.lng), ciudad: t.ciudad, ...(dest ? { dest } : {}) } : null;
  return { num: numero, lo: t.reply.lo, hi: t.reply.hi, fotos, nota: t.nota, lugar, tr, visita: t.visita, cot: t.cot };
}
export async function ligarCita(numero: string, opNumero: string) {
  await db().query(`update service_requests set operation_id = o.id from operations o where o.number = $2 and o.status not in ('declined', 'cancelled', 'expired') and service_requests.number = $1 and service_requests.status = 'used'`, [numero, opNumero]);
  // Quien la tuvo y dijo que no podía ya lo sabe: no recibe «eligieron a otro».
  const L = (await db().query<{ b: string }>(`select t.business_id as b from request_targets t join service_requests r on r.id = t.request_id
    where r.number = $1 and r.mode in ${MODOS_AUTO_SQL} and r.status = 'used' and t.status = 'closed' and t.closed_from is distinct from 'used'`, [numero])).rows;
  for (const x of L) await (await import("./avisos")).avisarNegocio(x.b, "pq_cerrado", { cliente: { es: "El cliente", en: "The customer" }, num: numero }, { href: `/panel/${x.b}/hoy?det=sol:${numero}`, ref: ["request", numero] }); // a quien no se quedó el trabajo, sin el nombre (S-103)
}
/* HGR-20 (24 dic) · El negocio elegido dijo «No puedo» (o canceló la cita): el presupuesto se abre otra vez, dentro de la transacción que cierra esa cita (lib/citas-flujo.ts y
   lib/citas-negocio.ts, con «cita:»+negocio y la fila de la cita tomados; después, la solicitud y sus destinos, como usarPre).
   · Los demás vuelven a como estaban al elegir (closed_from). Sus fechas no se tocan: cada precio vale hasta la suya; si ya pasaron todas, sale «venció» y se pide otra vez («reenviar»).
   · Quien no había contestado queda sin respuesta: la persona no lo puede elegir. · Sin ningún precio, la solicitud queda vencida y se manda otra vez, con sus topes de siempre.
   · El que no pudo queda cerrado con closed_from «used»: ni se elige ni la recibe al reenviar. Solo cotizaciones y traslados: un pre-estimado va a uno solo y una pieza se aparta. */
export async function reabrirPresupuesto(c: PoolClient, opId: string, negocio: string): Promise<void> {
  const s = (await c.query<{ id: string }>(
    `select r.id::text from operations o join service_requests r on r.number = o.details#>>'{pre,num}' and r.user_id = o.user_id
      where o.id = $1::bigint and o.business_id = $2 and o.kind = 'appointment' and o.status in ('declined', 'cancelled') and r.mode in ${MODOS_AUTO_SQL} and r.mode <> 'pz' and r.status = 'used'
        and exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = $2 and t.status = 'used') for update of r`, [opId, negocio])).rows[0];
  if (!s) return;
  await c.query(`update request_targets set status = 'closed', closed_from = 'used' where request_id = $1::bigint and business_id = $2 and status = 'used'`, [s.id, negocio]);
  await c.query(`update request_targets set status = case closed_from when 'sent' then 'expired' else closed_from end, closed_from = null where request_id = $1::bigint and status = 'closed' and closed_from in ('sent', 'rng', 'see')`, [s.id]);
  await c.query(`update service_requests r set status = case when exists (select 1 from request_targets t where t.request_id = r.id and t.status in ('rng', 'see')) then 'answered' else 'expired' end, operation_id = null, updated_at = now() where r.id = $1::bigint`, [s.id]);
}
/* Para la cita que el negocio no pudo tomar: el presupuesto del que salió, si sigue sin elegir a otro. `hay`: queda alguno con un precio que vale. */
export async function presupuestoDeCita(userId: string, cita: string): Promise<{ numero: string; hay: boolean } | null> {
  if (!/^C-\d{1,10}$/.test(cita)) return null;
  return (await db().query<{ numero: string; hay: boolean }>(
    `select r.number as numero, r.status = 'answered' and coalesce(r.valid_until > now(), false) and exists (select 1 from request_targets t where t.request_id = r.id and t.status in ('rng', 'see') and ${PRECIO_VALE} and not negocio_se_fue(t.business_id)) as hay
       from operations o join service_requests r on r.number = o.details#>>'{pre,num}' and r.user_id = o.user_id
      where o.number = $2 and o.user_id = $1 and o.status in ('declined', 'cancelled') and r.mode in ${MODOS_AUTO_SQL} and r.mode <> 'pz' and r.status in ('answered', 'expired')
        and exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = o.business_id and t.closed_from = 'used')`, [userId, cita])).rows[0] ?? null;
}

/* Para el Booking: el pre-estimado o presupuesto vigente que la persona trae (solo lectura; usarPre lo confirma al enviar). */
export async function preVigente(userId: string, numero: string, negocio: string, svc: string): Promise<{ num: string; lo: number; hi: number; nota: string; mode: string; lugar: boolean; visita: number | null; cot: DeCot["cot"]; veh: string | null; casa: string | null } | null> {
  if (!NUM.test(numero) || !/^\d{1,18}$/.test(String(svc))) return null;
  // lugar: el pre-estimado ya trae dónde está el carro (a domicilio); al reservar con él, el servidor lo reutiliza (usarPre) y la pantalla no lo vuelve a pedir.
  return (await db().query<{ num: string; lo: number; hi: number; nota: string; mode: string; lugar: boolean; visita: number | null; cot: DeCot["cot"]; veh: string | null; casa: string | null }>(
    `select r.number as num, (t.reply->>'lo')::int as lo, (t.reply->>'hi')::int as hi, coalesce(r.form->>'nota', '') as nota, r.mode, (r.address_geom is not null) as lugar, r.vehicle_id::text as veh /* AUT-16 · el carro que se cotizó */, r.home_id::text as casa /* HGR-60 · y la casa */, ${VISITA_COT} as visita, ${COT} as cot from service_requests r join request_targets t on t.request_id = r.id
      where r.user_id = $1 and r.number = $2 and t.business_id = $3 and ${PRECIO_VALE} and t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now() and ${MISMO_SERVICIO}`, [userId, numero, negocio, svc])).rows[0] ?? null;
}

/* ── Presupuesto a hasta 3 (pq): Hogar (servicios «presupuesto») y, C-2a (19 dic), cotizar un trabajo de Auto a hasta 3 talleres. Un solo motor; qué
   servicio lo admite lo dice admitePq (lib/solicitudes-comun.ts). Comparado con RepairPal y Openbay (cotizar una reparación a varios talleres y comparar)
   y Thumbtack (hasta 3 responden). ── */
/* La nota pública de un negocio (alias st), solo si ya tiene reseñas. */
const ESTRELLA = "case when coalesce(st.review_count, 0) > 0 then round(st.rating_avg::numeric, 1)::float end";
export const AREAS_PQ = ["cocina", "bano", "sotano", "techo", "afuera", "toda"];
export type CandPq = { id: string; nombre: string; foto: string | null; item: string; visita: number; ok: boolean; millas: number | null; dias: [number, number] | null; est?: number | null /* su nota, si ya tiene reseñas */;
  /* Hogar · por qué no se puede elegir: no llega, no pudimos ubicar tu casa, o solo trabaja con dueños (nulo o ausente = se puede). */
  motivo?: "fuera" | "sin_punto" | "duenos" | null };
/* La app nueva enseña la nota de cada negocio de la lista. Se lee aparte y solo con ella: quién sale en la lista, y con qué datos, no cambia. */
export async function conNota(L: CandPq[]): Promise<CandPq[]> {
  if (!L.length) return L;
  const N = new Map((await db().query<{ id: string; est: number | null }>(`select st.business_id as id, ${ESTRELLA} as est from business_stats_cache st where st.business_id = any($1::text[])`, [L.map((x) => x.id)])).rows.map((x) => [x.id, x.est]));
  return L.map((x) => ({ ...x, est: N.get(x.id) ?? null }));
}
/* El servicio de origen: su rubro, su forma de cobrar y el botón de su perfil (subcategory_profiles del items.subcategory_id), y si el negocio tiene
   las cotizaciones en pausa. */
type OrigenPq = { id: string; name: Bi; city: string; cat: string; k: string; cta: string | null; pausa: boolean; bstatus: string; pm: boolean; pq: string | null; sub: string | null };
async function origenPq(c: Q, negocio: string, svc: string): Promise<OrigenPq | null> {
  return (await c.query<OrigenPq>(
    `select i.id::text, i.name, b.city_id as city, b.category_id as cat, coalesce(i.svc_kind, 'fijo') as k, sp.cta, b.status as bstatus,
            coalesce(b.modules_off, '{}'::jsonb) ? 'cot' as pausa, coalesce(i.svc_attrs->'pm' = 'true'::jsonb, false) as pm, sp.ask->>'pq' as pq, item_subcategoria(i.id) as sub
       from items i join businesses b on b.id = i.business_id left join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id
      where i.id = $1::bigint and i.business_id = $2 and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}`, [svc, negocio])).rows[0] ?? null;
}
/* CA-2b · Los filtros NEG-AUTO / NEG-HOGAR de este archivo son del motor de solicitudes de oficios (cotizar, pieza, urgencia). Qué categorías lo usan y con qué reglas lo dice
   el registro (SOL y rubroSol, lib/solicitudes-comun.ts; aquí, rubroDe): toda otra categoría da null y no truena. */

/* ── H-2 (23 dic) · «Hasta 3» y pre-estimado de Hogar: quién puede recibir la solicitud. Un solo juego de condiciones para la lista, el envío y «Mandar otra vez».
   Comparado con Thumbtack y Angi (se pide por oficio y por zona; cada profesional tiene su tope) y HomeAdvisor (la misma solicitud a unos pocos). ── */
/* Un negocio que hoy no atiende: dejó de dar servicio o el equipo lo cerró un tiempo (alias b). Lo que se pide para ahora mismo mira además si cerró hoy (alias ci, su ciudad). */
const SIN_CIERRE = "not negocio_se_fue(b.id) and not coalesce(b.temp_closed_until > now(), false)";
const ATIENDE_HOY = `${SIN_CIERRE} and b.closed_on is distinct from (now() at time zone ci.timezone)::date`;
/* Recibe solicitudes de esa subcategoría: activo, abierto, con cotizaciones sin pausa, bajo su tope del día y con lo que esa subcategoría pide declarar
   (solicitud_admitida, 0757: una empresa de mudanza, su licencia). La cuenta es exacta: se llega aquí con el candado del negocio (candadosHogar). */
const RECIBE_HOGAR = (sub: string) => `b.category_id = 'NEG-HOGAR' and b.status = 'active' and ${SIN_CIERRE} and not (coalesce(b.modules_off, '{}'::jsonb) ? 'cot') and solicitud_admitida(b.id, ${sub})
        and (select count(*) from request_targets t2 join service_requests r2 on r2.id = t2.request_id
              where t2.business_id = b.id and t2.notified_at > now() - interval '1 day' and r2.rubro = 'hogar' and r2.mode in ${SOL.hogar.modos}) < ${cfgSql(SOL.hogar.maxNeg)}`;
/* Por qué ese negocio no puede tomar el trabajo en esa casa (alias a: g, su punto, y tenure); nulo = puede. */
const MOTIVO_CASA = `case ${ZONA("b", "a.g")} when 'fuera' then 'fuera' when 'sin_punto_negocio' then 'fuera' when 'sin_punto_destino' then 'sin_punto'
                 else case when a.tenure = 'inq' and b.filter_values && array['dueno','land'] and not (b.filter_values && array['inq']) then 'duenos' end end`;
/* 1.º cada negocio (en orden, para que dos envíos no se crucen), 2.º la persona. Después, el artículo y las filas. */
async function candadosHogar(c: Q, userId: string, negocios: string[]) {
  for (const b of [...new Set(negocios)].sort()) await c.query(`select pg_advisory_xact_lock(hashtext('sol:' || $1::text))`, [b]);
  await c.query(`select pg_advisory_xact_lock(hashtext('pq:' || $1::text))`, [userId]);
}
/* Los topes de la persona en Hogar (presupuestos y pre-estimados juntos, aparte de Auto). */
async function topesHogar(c: Q, userId: string): Promise<{ ok: false; msg: Bi } | null> {
  const T = await valores(SOL.hogar.abiertas, SOL.hogar.dia), cuenta = await cuentaPq(c, userId, "hogar");
  if (cuenta.abiertas >= T.sol_hg_abiertas) return no(`Ya tienes ${T.sol_hg_abiertas} solicitudes de Hogar abiertas. Espera sus respuestas o cancela una para pedir otra.`, `You already have ${T.sol_hg_abiertas} open Home requests. Wait for their replies or cancel one to send another.`);
  if (cuenta.hoy >= T.sol_hg_dia) return no(`Llegaste a ${T.sol_hg_dia} solicitudes de Hogar hoy. Vuelve a intentarlo mañana.`, `You reached ${T.sol_hg_dia} Home requests today. Try again tomorrow.`);
  return null;
}
/* Un negocio de la ficha (pre-estimado): ¿recibe hoy? El que no declaró su licencia de mudanza sigue con su reserva directa. */
async function recibeHogar(c: Q, negocio: string, item: string): Promise<{ ok: false; msg: Bi } | null> {
  const x = (await c.query<{ ok: boolean; lic: boolean; abierto: boolean }>(`select ${RECIBE_HOGAR("item_subcategoria($2::bigint)")} as ok, solicitud_admitida(b.id, item_subcategoria($2::bigint)) as lic, ${SIN_CIERRE} as abierto from businesses b where b.id = $1`, [negocio, item])).rows[0];
  if (x?.ok) return null;
  // Cerrado un tiempo o ya no da servicio: no es por hoy, no se promete «mañana».
  if (!x?.abierto) return no("Este negocio no está recibiendo solicitudes. Elige otro.", "This business is not taking requests. Pick another.");
  return !x.lic ? no("Este negocio todavía no recibe solicitudes de este trabajo. Puedes reservar directo o elegir otro.", "This business does not take requests for this job yet. You can book directly or pick another.")
    : no("Este negocio no recibe más solicitudes por hoy. Elige otro o vuelve mañana.", "This business is not taking more requests today. Pick another or come back tomorrow.");
}
/* Los negocios de Hogar que hacen ese trabajo: con un servicio de presupuesto de la MISMA subcategoría que el servicio pedido (la suya o la de su plantilla). Un servicio
   sin clasificar se busca por las subcategorías de su negocio. Pro, más el de la ficha. El de la ficha primero, los que sí llegan antes que los que no, y del más cerca al más
   lejos. Quien no puede tomarlo sale marcado con su motivo y no se elige; sin casa guardada, la lista se mira y al enviar se pide la casa. */
async function candHogar(c: Q, userId: string | null, negocio: string, svc: string): Promise<CandPq[]> {
  const L = (await c.query<CandPq>(
    `with o as (select ${SUBS_A_LA_VISTA("b")} as subs, b.city_id, item_subcategoria(i.id) as sub from businesses b join items i on i.business_id = b.id where b.id = $1 and i.id = $2::bigint and i.svc_kind = 'pres' and b.category_id = 'NEG-HOGAR' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}),
          casa as (select true as hay, ${PUNTO_CASA("a")} as g, h.tenure, ${ESTADO_DIR("a")} as estado from user_homes h join user_addresses a on a.id = h.address_id where h.user_id = $3::uuid and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1),
          l as (select b.id, b.name as nombre, ${FOTO_NEG} as foto, p.id::text as item, p.price_cents as visita, case when a.hay then ${MOTIVO_CASA} end as motivo,
                  case when a.g is not null and b.geo_publico is not null then round((ST_Distance(a.g, b.geo_publico) / 1609.344)::numeric, 1)::float end as millas,
                  case when p.svc_attrs ? 'days' then array[(p.svc_attrs->'days'->>0)::int, (p.svc_attrs->'days'->>1)::int] end as dias
             from o cross join businesses b left join casa a on true left join business_stats_cache st on st.business_id = b.id
             join lateral (select i.id, i.price_cents, i.svc_attrs from items i left join service_templates tp on tp.id = i.template_id
                            where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'pres' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}
                              and (o.sub is null or coalesce(i.subcategory_id, tp.subcategory_id) = o.sub) and (a.hay is null or articulo_en_estado(i.id, a.estado) is not false)
                            order by (i.id = $2::bigint) desc, i.sort, i.id limit 1) p on true
            where b.city_id = o.city_id and ${RECIBE_HOGAR("o.sub")} and (b.id = $1 or (coalesce(st.plan, 'free') = 'pro' and (o.sub is not null or ${TIENE_SUB_A_LA_VISTA("b", "o.subs")}))))
     select l.id, l.nombre, l.foto, l.item, l.visita, l.motivo is null as ok, l.millas, l.dias, l.motivo from l order by (l.id = $1) desc, ok desc, l.millas nulls last, l.nombre, l.id limit 12`, [negocio, svc, userId])).rows;
  return L.map(({ motivo, ...x }) => (motivo ? { ...x, motivo } : x)); // el motivo, solo en quien no puede
}
/* «Mandar otra vez» en Hogar: de los destinos de esa solicitud, los que hoy la podrían recibir, mirando la casa de la solicitud. */
async function aptosHogar(c: Q, solicitud: string): Promise<string[]> {
  return (await c.query<{ b: string }>(
    `select b.id as b from service_requests r join request_targets t on t.request_id = r.id join businesses b on b.id = t.business_id left join business_stats_cache st on st.business_id = b.id
       join items i on i.id = t.item_id and i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}
       join lateral (select ${PUNTO_CASA("x")} as g, h.tenure, ${ESTADO_DIR("x")} as estado from user_homes h join user_addresses x on x.id = h.address_id
                      where h.id = r.home_id and h.user_id = r.user_id and h.removed_at is null and x.removed_at is null) a on true
      where r.id = $1::bigint and ${RECIBE_HOGAR("item_subcategoria(i.id)")} and ${MOTIVO_CASA} is null and articulo_en_estado(i.id, a.estado) is not false
        and i.svc_kind = any (case when r.mode = 'pq' then array[$2::text] else $3::text[] end)
        and (r.mode = 'pre' or coalesce(st.plan, 'free') = 'pro' or case when r.form ? 'origen' then r.form->>'origen' = i.id::text else t.sort = 0 end)`, [solicitud, SOL.hogar.pq, SOL.hogar.pre])).rows.map((x) => x.b);
}

/* El lugar guardado de la persona (su casa predeterminada, si no su dirección predeterminada, si no la más nueva), solo para las millas que ve ELLA. */
const lugarGuardado = (u: string) => `select a.geo from user_addresses a left join user_homes h on h.address_id = a.id and h.user_id = a.user_id and h.removed_at is null
   where a.user_id = ${u}::uuid and a.removed_at is null and a.geo is not null order by (h.id is not null and h.is_default) desc, (h.id is not null) desc, a.is_default desc, a.created_at desc, a.id limit 1`;
/* Auto: talleres activos de la misma ciudad con un servicio vivo que se cotiza de la MISMA subcategoría del servicio de origen (items.subcategory_id, no
   la del negocio); Pro, más el de la ficha aunque sea Free; con las cotizaciones sin pausa; bajo su tope del día (sol_pq_max_neg: lo que ya recibió en
   las últimas 24 h, cotizaciones y piezas); y que atiende el vehículo de la persona con la misma regla que el pre-estimado y la cita (suyo(): las clases
   y las marcas del taller; solo si el perfil pide el vehículo y la persona tiene uno). Las millas, solo para la persona: desde el punto público del
   taller hasta su lugar guardado (su casa o su dirección predeterminada); sin lugar, sin millas. Ningún lugar de la persona llega al taller. El de la
   ficha primero, luego los más cerca, luego por nombre; hasta 12.
   C-2a · Una pieza (pz): lo mismo, con un servicio vivo cuyo perfil tiene el botón «piezas» (repuestos nuevos y yonke; cualquier forma de cobrar). */
/* C-2b · Llantas por medida (llanta): un servicio vivo con «precio según la medida» (svc_attrs.pm) de la MISMA subcategoría que el de origen. */
const CAND_ORIGEN = { pq: "i.svc_kind = 'cotiza' and sp.cta = 'cotizar'", pz: "sp.cta = 'piezas'", llanta: "i.svc_attrs->'pm' = 'true'::jsonb" } as const;
const CAND_SERVICIO = { pq: "i.svc_kind = 'cotiza' and i.subcategory_id = o.sub",
  pz: "exists (select 1 from subcategory_profiles s2 where s2.subcategory_id = i.subcategory_id and s2.cta = 'piezas')",
  llanta: "i.svc_attrs->'pm' = 'true'::jsonb and i.subcategory_id = o.sub" } as const;
/* z: sin vehículo guardado, el tamaño que eligió la persona (0 carro, 1 SUV o pickup, 2 van) pasa la misma regla de clase con TODOS los candidatos.
   El tope del día por negocio (sol_pq_max_neg) se cuenta sin candado por negocio: entre personas que piden a la vez al mismo negocio puede pasarse
   por pocas (un tope aproximado, que no promete exactitud). */
/* C-2b · o.origen (traslado): el punto de recogida, ya resuelto en el servidor (lugarDe). Solo es candidato quien lo cubre (el punto queda dentro de la
   zona del negocio, la misma regla que zonaNegocio; sin punto público, no es candidato y el Super Admin lo ve en su ficha: «sin ubicación»); las millas
   y el orden salen desde ese punto. o.clases (flota): el negocio atiende TODAS esas clases (category_attrs.veh; sin la lista, atiende todas). */
async function candAuto(c: Q, userId: string | null, negocio: string, svc: string, modo: "pq" | "pz" | "llanta" = "pq", z: number | null = null,
  o: { origen?: { lat: number; lng: number; texto: string } | null; clases?: string[] } = {}): Promise<CandPq[]> {
  const og = o.origen ?? null;
  return (await c.query<CandPq>(
    `with o as (select i.subcategory_id as sub, b.city_id, coalesce(sp.ask->>'veh', 'no') as veh from businesses b join items i on i.business_id = b.id join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id
                 where b.id = $1 and i.id = $2::bigint and b.category_id = 'NEG-AUTO' and ${CAND_ORIGEN[modo]} and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}),
          v0 as (select case when size = 'v' then 's' else size end as cls, make from user_vehicles where user_id = $3::uuid and removed_at is null order by is_default desc, created_at desc limit 1),
          v as (select cls, make from v0 union all select case when $4::int = 0 then 'c' else 's' end, 'otra' where $4::int is not null and not exists (select 1 from v0)),
          lg as (${lugarGuardado("$3")})
     select b.id, b.name as nombre, ${FOTO_NEG} as foto, p.id::text as item, p.price_cents as visita, true as ok,
            case when $5::float8 is not null then case when b.geo_publico is not null then round((ST_Distance(st_setsrid(st_point($6::float8, $5::float8), 4326)::geography, b.geo_publico) / 1609.344)::numeric, 1)::float end
                 else (select round((ST_Distance(l.geo, b.geo_publico) / 1609.344)::numeric, 1)::float from lg l where b.geo_publico is not null) end as millas,
            case when p.svc_attrs ? 'days' then array[(p.svc_attrs->'days'->>0)::int, (p.svc_attrs->'days'->>1)::int] end as dias
       from o, businesses b left join business_stats_cache st on st.business_id = b.id
       join lateral (select i.id, i.price_cents, i.svc_attrs from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live'
                      and ${CAND_SERVICIO[modo]} and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")} and ($8::text is null or articulo_en_estado(i.id, ${ESTADO_TEXTO("$8")})) order by (i.id = $2::bigint) desc, i.sort, i.id limit 1) p on true
      where b.category_id = 'NEG-AUTO' and b.status = 'active' and b.city_id = o.city_id and not (coalesce(b.modules_off, '{}'::jsonb) ? 'cot') and (b.id = $1 or coalesce(st.plan, 'free') = 'pro')
        and (select count(*) from request_targets t join service_requests r on r.id = t.request_id
              where t.business_id = b.id and t.notified_at > now() - interval '1 day' and r.mode in ${MODOS_AUTO_SQL}) < ${cfgSql("sol_pq_max_neg")}
        and ($5::float8 is null or (b.geo is not null and b.geo_publico is not null
             and ST_DWithin(st_setsrid(st_point($6::float8, $5::float8), 4326)::geography, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344)))
        and (cardinality($7::text[]) = 0 or jsonb_typeof(b.category_attrs->'veh') is distinct from 'array' or b.category_attrs->'veh' ?& $7::text[])
        and (o.veh = 'no' or not exists (select 1 from v where (jsonb_typeof(b.category_attrs->'veh') = 'array' and not (b.category_attrs->'veh' ? v.cls))
                                                         or (jsonb_typeof(b.category_attrs->'mk') = 'array' and v.make <> 'otra' and not (b.category_attrs->'mk' ? v.make))))
      order by (b.id = $1) desc, millas nulls last, b.name, b.id limit 12`, [negocio, svc, userId, z, og?.lat ?? null, og?.lng ?? null, o.clases ?? [], og?.texto ?? null])).rows;
}

/* Los candidatos de un servicio: Hogar, por su subcategoría y con su interruptor (sol_pq_hogar); Auto solo con el interruptor global encendido (sol_pq_auto) y un servicio que admitePq.
   C-2b · extra.origen (traslado, perfil con ask.pq «traslado»; cambio 7): dónde se recoge el carro, resuelto aquí con lugarDe y el negocio de la ficha
   (la misma regla estricta que el envío); sin él, si no se ubica o si queda fuera de la zona de la ficha, no hay candidatos. extra.flota (perfil con ask.pq «flota»): las clases que se piden. La misma lista que valida pedirPq (lista y envío
   coinciden: la misma candAuto con lo mismo). */
export async function candidatosPq(userId: string | null, negocio: string, svc: string, z: number | null = null, extra: { origen?: unknown; flota?: unknown } = {}): Promise<CandPq[]> {
  if (!/^\d{1,18}$/.test(svc) || typeof negocio !== "string") return [];
  const o = await origenPq(db(), negocio, svc);
  if (o && rubroDe(o.cat) === "auto") {
    if (!admitePq("auto", o.k, o) || o.pausa || o.bstatus !== "active" || (await valor("sol_pq_auto")) !== 1) return [];
    let origen: { lat: number; lng: number; texto: string } | undefined;
    if (o.pq === "traslado") {
      const e = entradaLugar(extra.origen);
      if (!e || !userId) return [];
      const l = await lugarDe(db(), userId, e, negocio);
      if (!l.ok) return [];
      origen = { lat: l.lugar.lat, lng: l.lugar.lng, texto: l.lugar.texto };
    }
    const fl = o.pq === "flota" ? flotaDe(extra.flota) : null;
    if (o.pq === "flota" && !fl) return [];
    return candAuto(db(), userId, negocio, svc, "pq", z, { origen, clases: clasesFlota(fl) });
  }
  if (!o || rubroDe(o.cat) !== "hogar" || !admitePq("hogar", o.k, o) || (await valor(SOL.hogar.on)) !== 1) return [];
  return candHogar(db(), userId, negocio, svc);
}

/* Lo que manda la persona. Hogar: áreas, medidas, nota y fotos. Auto: lo que pide el perfil del servicio (vehículo, respuestas a sus preguntas, fotos y
   «va por seguro»), la nota y, sin vehículo guardado, el tamaño (z: 0 carro, 1 SUV o pickup, 2 van) cuando el perfil no lo exige. */
export type PqIn = { negocio: string; svc: string; negocios: string[]; areas?: string[]; nota: string; medidas?: string; fotos: string[]; clave: string;
  resp?: string[]; seguro?: boolean | null; z?: number | null;
  /* H-2 · Hogar: lo que decía la lista que cobra cada elegido por la visita (centavos por negocio). Lo que se guarda lo lee el servidor. */
  vistas?: Record<string, number>;
  /* C-2b · Traslado (perfil con ask.pq «traslado»): dónde se recoge y a dónde se lleva (EntradaLugar, como «dónde está tu carro»), la fecha deseada
     (AAAA-MM-DD, de hoy a TR_DIAS días), si enciende y si rueda. */
  origen?: EntradaLugar | null; destino?: EntradaLugar | null; fecha?: string | null; enc?: boolean | null; rueda?: boolean | null;
  /* C-2b · Flota (perfil con ask.pq «flota»): { n 1-200, tipos ⊆ c s v m d (al menos 1), cada: una | sem | mes | tri | sem6 } (flotaDe). */
  flota?: { n: number; tipos: string[]; cada: string } | null };
const PQ_APAGADO_HOGAR = no("Por ahora no se puede pedir presupuesto a varios negocios.", "Asking several businesses for an estimate is not available right now.");
const SIN_PQ = no("Uno de esos negocios ya no recibe presupuestos.", "One of those businesses no longer takes estimate requests.");
const TR_FECHA_PASO = no("La fecha del traslado ya pasó: pídelo otra vez con otra fecha.", "The transport date has passed: request it again with another date.");
const SIN_TALLER = no("Uno de esos talleres ya no recibe cotizaciones. Elige otro.", "One of those shops no longer takes quote requests. Pick another.");
const PQ_APAGADO = no("Por ahora no se puede pedir cotización a varios talleres.", "Asking several shops for a quote is not available right now.");
/* El choque del índice único de la clave de doble toque (0495): la solicitud ya existe; se devuelve la de esa persona. */
const claveRepetida = (e: unknown) => (e as { code?: string; constraint?: string })?.code === "23505" && (e as { constraint?: string }).constraint === "service_requests_clave_uidx";
async function yaPorClave(userId: string, clave: string): Promise<string | null> {
  return (await db().query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2 order by created_at, id limit 1`, [userId, clave])).rows[0]?.number ?? null;
}
/* Toda solicitud con clave (pre-estimado, cotización, pieza, urgencia): dos toques con la misma clave al mismo tiempo dejan una sola; el otro recibe la que
   ya existe, sin error. */
async function laQueYaExiste(userId: string, clave: string, pedir: () => Promise<Res<{ numero: string }>>): Promise<Res<{ numero: string }>> {
  try {
    return await pedir();
  } catch (e) {
    if (!claveRepetida(e)) throw e;
    const ya = await yaPorClave(userId, clave);
    if (!ya) throw e;
    return { ok: true, numero: ya };
  }
}
/* Abierta = esperando respuesta, o con un precio que vale todavía (el suyo, reply.hasta: AUT-23), o respondida (también solo con «no») mientras otro destino puede contestar
   dentro de su plazo. Si todos dijeron «no lo hacemos» no está abierta: no queda nada que esperar ni que reservar. Una por servicio y persona (en una pieza, por la misma pieza); topes por persona (sol_pq_abiertas a la vez y sol_pq_dia al día,
   cotizaciones y piezas de Auto; cada «Mandar otra vez» cuenta en el día como un envío). */
const ABIERTA_PQ = "(r.status = 'sent' or (r.status = 'answered' and exists (select 1 from request_targets x where x.request_id = r.id and ((x.status in ('rng', 'see', 'ten', 'con') and r.valid_until > now() and coalesce((x.reply->>'hasta')::timestamptz > now(), true)) or (x.status = 'sent' and r.respond_by > now())))))";
const ENVIOS_HOY = "((r.created_at > now() - interval '1 day')::int + (select count(*) from jsonb_array_elements_text(case when jsonb_typeof(r.form->'re') = 'array' then r.form->'re' else '[]'::jsonb end) e(v) where e.v::timestamptz > now() - interval '1 day'))";
async function cuentaPq(c: Q, userId: string, rubro: RubroSol = "auto"): Promise<{ abiertas: number; hoy: number }> {
  return (await c.query<{ abiertas: number; hoy: number }>(
    `select count(*) filter (where ${ABIERTA_PQ})::int as abiertas, coalesce(sum(${ENVIOS_HOY}), 0)::int as hoy
       from service_requests r where r.user_id = $1 and r.mode in ${SOL[rubro].modos} and r.rubro = $2 and (r.created_at > now() - interval '60 days' or r.status in ('sent', 'answered'))`, [userId, rubro])).rows[0]!;
}
/* La abierta de ese servicio (y, en una pieza, de esa misma pieza: el texto sin mayúsculas), sin contar la solicitud que se está mandando otra vez. */
async function abiertaDe(c: Q, userId: string, modo: ModoAuto, origen: string, pieza: string | null, sin: string | null): Promise<string | null> {
  return (await c.query<{ number: string }>(
    `select r.number from service_requests r where r.user_id = $1 and r.mode = $2 and r.rubro = 'auto' and r.form->>'origen' = $3
        and ($4::text is null or lower(r.form->>'pieza') = lower($4::text)) and ($5::bigint is null or r.id <> $5::bigint) and ${ABIERTA_PQ}
      order by r.created_at desc, r.id desc limit 1`, [userId, modo, origen, pieza, sin])).rows[0]?.number ?? null;
}
/* Hogar · La abierta del mismo tipo de trabajo: la subcategoría del servicio pedido; si no la tiene, ese mismo servicio. */
async function abiertaHogar(c: Q, userId: string, sub: string | null, origen: string | null, sin: string | null): Promise<{ number: string; mismo: boolean } | null> {
  return (await c.query<{ number: string; mismo: boolean }>(
    `select r.number, coalesce(r.form->>'origen' = $3, false) as mismo from service_requests r where r.user_id = $1 and r.mode = 'pq' and r.rubro = 'hogar' and (r.subcategory_id = $2 or r.form->>'origen' = $3)
        and ($4::bigint is null or r.id <> $4::bigint) and ${ABIERTA_PQ} order by mismo desc, r.created_at desc, r.id desc limit 1`, [userId, sub, origen, sin])).rows[0] ?? null;
}
/* Lo mismo que se revisa al enviar, dicho antes: la solicitud abierta de esa persona para ese servicio (o ese tipo de trabajo). Solo lee lo suyo. */
export async function abiertaPara(userId: string | null, negocio: string, svc: string): Promise<{ numero: string; svc: Bi } | null> {
  if (!userId || !/^\d{1,18}$/.test(svc)) return null;
  const o = await origenPq(db(), negocio, svc);
  if (!o) return null;
  const n = rubroDe(o.cat) === "auto" ? await abiertaDe(db(), userId, o.pq === "traslado" ? "tr" : "pq", svc, null, null) : (await abiertaHogar(db(), userId, o.sub, svc, null))?.number ?? null;
  return n ? (await db().query<{ numero: string; svc: Bi }>(`select number as numero, coalesce(form->'svc', '{"es":"","en":""}'::jsonb) as svc from service_requests where user_id = $1 and number = $2`, [userId, n])).rows[0] ?? null : null;
}
/* «Pedir un precio» de Auto: las clases que se hacen en la ciudad (taller, pieza, gomas, traslado, varios carros) y el servicio por el que se entra a cada una; primero, los de este negocio. */
/* De los servicios de ese negocio, los que se piden igual que este (taller, traslado o varios carros). */
export async function mismaClase(negocio: string, svc: string): Promise<string[]> {
  return (await db().query<{ id: string }>(`select i.id::text as id from items i left join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id where i.business_id = $1 and i.removed_at is null and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}
    and exists (select 1 from items i2 left join subcategory_profiles s2 on s2.subcategory_id = i2.subcategory_id where i2.id = $2::bigint and i2.business_id = $1 and ${CONTROL_OK("i2")} and ${CON_PRECIO_CATALOGO("i2")} and s2.ask->>'pq' is not distinct from sp.ask->>'pq')`, [negocio, svc])).rows.map((x) => x.id);
}
export type ClasePedir = { clase: "a3" | "pz" | "gom" | "tras" | "flota"; negocio: string; svc: string };
export async function clasesPedir(negocio: string, svc: string): Promise<ClasePedir[]> {
  if (!/^\d{1,18}$/.test(svc)) return [];
  const [pq, pz] = [(await valor("sol_pq_auto")) === 1, (await valor("sol_pz")) === 1];
  const L = (await db().query<ClasePedir>(
    `with x as (select case when sp.cta = 'piezas' then 'pz' when i.svc_attrs->'pm' = 'true'::jsonb then 'gom' when sp.cta = 'cotizar' and i.svc_kind = 'cotiza' then case sp.ask->>'pq' when 'traslado' then 'tras' when 'flota' then 'flota' else 'a3' end end as clase,
                 b.id as negocio, i.id::text as svc, (b.id = $1) as suyo, (i.id = $2::bigint) as este, coalesce(st.plan, 'free') = 'pro' as pro, i.sort, i.id as n
            from businesses b0 join businesses b on b.city_id = b0.city_id and b.category_id = 'NEG-AUTO' and b.status = 'active' and not (coalesce(b.modules_off, '{}'::jsonb) ? 'cot') and ${SIN_CIERRE}
            join items i on i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}
            left join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id left join business_stats_cache st on st.business_id = b.id
           where b0.id = $1)
     select distinct on (clase) clase, negocio, svc from x where clase is not null and (suyo or pro) order by clase, este desc, suyo desc, sort, n`, [negocio, svc])).rows;
  return (["a3", "pz", "gom", "tras", "flota"] as const).flatMap((k) => L.filter((x) => x.clase === k && (k === "pz" || k === "gom" ? pz : pq)));
}
const YA_ABIERTA = no("Ya tienes una abierta para lo mismo. Espera sus respuestas.", "You already have an open one for the same thing. Wait for its replies.");
const topePqAbiertas = (n: number) => no(`Ya tienes ${n} cotizaciones abiertas. Espera sus respuestas o cancela una para pedir otra.`, `You already have ${n} open quote requests. Wait for their replies or cancel one to send another.`);
const topePqDia = (n: number) => no(`Llegaste a ${n} cotizaciones hoy. Vuelve a intentarlo mañana.`, `You reached ${n} quote requests today. Try again tomorrow.`);

export async function pedirPq(userId: string, f: PqIn): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !/^\d{1,18}$/.test(String(f?.svc)) || typeof f.negocio !== "string") return no("Revisa tu solicitud y vuelve a intentarlo.", "Check your request and try again.");
  try {
    const o = await origenPq(db(), f.negocio, f.svc);
    const rubro = rubroDe(o?.cat);
    if (!rubro) return no("Ese servicio ya no está.", "That service is no longer available.");
    return rubro === "auto" ? await pedirPqAuto(userId, f) : await pedirPqHogar(userId, f);
  } catch (e) {
    // Dos toques con la misma clave al mismo tiempo: el índice único deja pasar uno; el otro recibe la que ya existe.
    if (!claveRepetida(e)) throw e;
    const ya = await yaPorClave(userId, f.clave);
    if (!ya) throw e;
    return { ok: true, numero: ya };
  }
}

async function pedirPqHogar(userId: string, f: PqIn): Promise<Res<{ numero: string }>> {
  if ((await valor(SOL.hogar.on)) !== 1) return PQ_APAGADO_HOGAR;
  await vencerSolicitudes({ userId });
  // El filtro de teléfonos mira el texto entero, antes de recortarlo.
  const nota0 = String(f.nota ?? "").trim().replace(/\s+/g, " "), medidas0 = String(f.medidas ?? "").trim();
  if (TEL.test(nota0) || TEL.test(medidas0)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const nota = nota0.slice(0, 500), medidas = medidas0.slice(0, 60);
  if (nota.length < 10) return no("Cuéntales qué quieres hacer (al menos 10 letras).", "Tell them what you want done (at least 10 characters).");
  const fotos0 = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos0.length > 6) return no("Hasta 6 fotos.", "Up to 6 photos.");
  const sel = Array.isArray(f.negocios) ? [...new Set(f.negocios.map(String))] : [];
  if (!sel.length) return no("Elige al menos un negocio.", "Pick at least one business.");
  // A cuántos negocios va: Configuración (sol_hg_n), nunca más de 3.
  const n = Math.min(3, await valor("sol_hg_n"));
  if (sel.length > n) return no(n === 1 ? "Elige un solo negocio." : `Hasta ${n} negocios.`, n === 1 ? "Pick one business." : `Up to ${n} businesses.`);
  const areas = (Array.isArray(f.areas) ? f.areas : []).map(String).filter((x) => AREAS_PQ.includes(x)).slice(0, 6);
  let numero = "", B: string[] = [];
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    // Los candados primero: dos toques seguidos no crean dos solicitudes, y los topes (de la persona y de cada negocio) se cuentan uno detrás del otro.
    await candadosHogar(c, userId, sel);
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    const s = await origenPq(c, f.negocio, f.svc);
    if (!s || s.bstatus !== "active" || rubroDe(s.cat) !== "hogar") return no("Ese servicio ya no está.", "That service is no longer available.");
    if (s.pausa) return no(PAUSA_COT.es, PAUSA_COT.en);
    if (!admitePq("hogar", s.k, s)) return no("Ese servicio no se pide a varios negocios.", "That service cannot be requested from several businesses.");
    // Una abierta por tipo de trabajo: la de este mismo servicio se abre; la de otro servicio igual, se dice.
    const abierta = await abiertaHogar(c, userId, s.sub, s.id, null);
    if (abierta) return abierta.mismo ? { ok: true, numero: abierta.number } : YA_ABIERTA;
    const tope = await topesHogar(c, userId);
    if (tope) return tope;
    // Lo que pide el perfil de la subcategoría del servicio (del servidor, nunca del cliente). Sin perfil, la foto es obligatoria.
    const A = await askServicio(f.negocio, s.id, c);
    const pideFotos = A?.ask.fotos ?? "req", fotos = pideFotos === "no" ? [] : fotos0;
    if (pideFotos === "req" && !fotos.length) return no("Agrega al menos una foto.", "Add at least one photo.");
    const R = respuestasDe(f.resp, A?.preguntas ?? []);
    if (!R.ok) return R;
    const casa = (await c.query<{ id: string; dir: string; tenure: string }>(
      `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure from user_homes h join user_addresses a on a.id = h.address_id
        where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId])).rows[0];
    if (!casa) return no("Agrega tu casa.", "Add your home.");
    // Los elegidos, contra los candidatos de este momento.
    const C = await candHogar(c, userId, f.negocio, s.id), elegidos = sel.map((id) => C.find((x) => x.id === id));
    if (elegidos.some((x) => !x)) return SIN_PQ;
    const malo = elegidos.find((x) => !x!.ok);
    if (malo) return malo.motivo === "sin_punto" ? CASA_SIN_PUNTO : malo.motivo === "duenos" ? no(`${malo.nombre} solo trabaja con dueños de casa.`, `${malo.nombre} only works with homeowners.`)
      : no("Uno de esos negocios no llega hasta tu casa.", "One of those businesses does not reach your home.");
    // H-2 · Se manda con la visita que la persona vio: si un negocio la subió con la lista abierta, no sale sin enseñarle la nueva.
    const subio = elegidos.find((x) => { const v = f.vistas?.[x!.id]; return typeof v === "number" && x!.visita > v; });
    if (subio) return no(`${subio.nombre} cambió lo que cobra por la visita: ahora son ${money(subio.visita)}. Revísalo y vuelve a enviar.`, `${subio.nombre} changed its visit fee: it is now ${money(subio.visita)}. Check it and send again.`);
    numero = `Q-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    const form = { clave: f.clave, svc: s.name, k: s.k, origen: s.id, nota, areas, medidas: medidas || null, cuando: "sem", casa: { dir: casa.dir, tenure: casa.tenure },
      ...(A?.ask.seguro && typeof f.seguro === "boolean" ? { seguro: f.seguro } : {}) };
    // Las respuestas, en su columna (el borrado de cuenta la anula), nunca dentro de form.
    const id = (await c.query<{ id: string }>(
      `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by, customer_answers) values ($1, 'pq', $2, $3, 'NEG-HOGAR', 'hogar', $4::uuid, $5::jsonb, now() + make_interval(hours => ${cfgSql("sol_pq_h")}), $6::jsonb) returning id::text`,
      [numero, userId, s.city, casa.id, JSON.stringify(form), R.v ? JSON.stringify(R.v) : null])).rows[0]!.id;
    let k = 0;
    for (const x of elegidos) await c.query(`insert into request_targets (request_id, business_id, item_id, sort, shown_visit_cents) values ($1::bigint, $2, $3::bigint, $4, $5::int)`, [id, x!.id, x!.item, k++, x!.visita]);
    if (fotos.length) {
      const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
      if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    B = elegidos.map((x) => x!.id);
    return { ok: true, numero };
  });
  if (r.ok && B.length) await avisarPq(userId, numero, B);
  return r;
}

/* C-2b · Las millas del AVISO al negocio (biz_tr, biz_em): desde el centro de la zona (~500 m, ZONA_GRADOS, la misma de ZONA_X_GEO de lugar-auto.ts)
   del lugar de la persona, nunca desde el punto exacto. La lista que ve la persona dueña sigue con sus millas exactas. p: el punto (origen de un
   traslado o lugar del carro de una urgencia) o { casa: userId } (la casa de una urgencia de Hogar, la misma de candEm). */
async function millasZona(c: Q, ids: string[], p: { lat: number; lng: number } | { casa: string; id?: string | null } | null): Promise<Record<string, string>> {
  const out: Record<string, string> = Object.fromEntries(ids.map((id) => [id, "—"]));
  if (!p || !ids.length) return out;
  const pt = "casa" in p
    ? (await c.query<{ lat: number | null; lng: number | null }>(`select st_y(a.geo::geometry) as lat, st_x(a.geo::geometry) as lng from user_homes h join user_addresses a on a.id = h.address_id
        where h.user_id = $1 and case when $2::uuid is null then h.removed_at is null and a.removed_at is null else h.id = $2::uuid end order by h.is_default desc, h.created_at desc limit 1`, [p.casa, p.id ?? null])).rows[0] ?? null
    : p;
  if (pt?.lat == null || pt.lng == null) return out;
  const R = (await c.query<{ id: string; mi: number }>(
    `select b.id, round((ST_Distance(st_setsrid(st_makepoint(round($3::float8 / ${ZONA_GRADOS}) * ${ZONA_GRADOS}, round($2::float8 / ${ZONA_GRADOS}) * ${ZONA_GRADOS}), 4326)::geography, b.geo_publico) / 1609.344)::numeric, 1)::float as mi
       from businesses b where b.id = any($1::text[]) and b.geo_publico is not null`, [ids, Number(pt.lat), Number(pt.lng)])).rows;
  for (const x of R) out[x.id] = String(x.mi);
  return out;
}

/* El aviso a cada negocio elegido (biz_pq, con el plazo de Configuración), después de guardar. C-2b · Un traslado: biz_tr, con las millas de cada
   negocio hasta el origen (mi). */
async function avisarPq(userId: string, numero: string, B: string[], tr: Record<string, string> | null = null) {
  const cl = (await db().query<{ n: string }>(`select nullif(first_name, '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" };
  const svc = (await db().query<{ s: string; e: string }>(`select form#>>'{svc,es}' as s, coalesce(nullif(form#>>'{svc,en}', ''), form#>>'{svc,es}', '') as e from service_requests where number = $1`, [numero])).rows[0];
  for (const b of B) await (await import("./avisos")).avisarNegocio(b, tr ? "biz_tr" : "biz_pq", { cliente: cl, svc: { es: svc?.s ?? "", en: svc?.e ?? "" }, ...(tr ? { mi: tr[b] ?? "—" } : {}), ...(await plazoPq()) }, { href: `/panel/${b}/hoy?det=sol:${numero}`, ref: ["request", numero] });
}

/* C-2a · Cotizar un trabajo de Auto a hasta 3 talleres. Todo se decide aquí, dentro de la transacción y con el candado de la persona: el interruptor
   global, la regla del servicio (admitePq), los talleres elegidos (candidatos de ese momento), el vehículo (suyo(), la misma regla que el pre-estimado),
   lo que pide el perfil, una abierta por servicio y los topes por persona. La cotización «va al taller»: no guarda casa, dirección ni punto.
   C-2b · El perfil decide la forma (ask.pq, del servidor): «traslado» = modo «tr» (Q-): el ORIGEN por lugarDe con el negocio de la ficha (regla
   estricta) en address_*, el DESTINO por lugarDe sin negocio (vale el centro del código postal: cambio 14) en tow_dest y dest_geom, y los candidatos
   cubren el origen; «flota» = form.flota validada (flotaDe) y candidatos que atienden todas sus clases. Comparado con uShip y Montway (traslado:
   origen, destino, fecha, si rueda; precio cerrado o rango) y YourMechanic Fleet y Fleetio (flota: cuántos, de qué tipo y cada cuánto). */
const fechaReal = (x: string) => { const d = new Date(`${x}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x; };
async function pedirPqAuto(userId: string, f: PqIn): Promise<Res<{ numero: string }>> {
  if ((await valor("sol_pq_auto")) !== 1) return PQ_APAGADO;
  // Lo que ya venció deja de contar como abierta.
  await vencerSolicitudes({ userId });
  // El filtro de teléfonos mira el texto entero, antes de recortarlo.
  const nota0 = String(f.nota ?? "").trim().replace(/\s+/g, " ");
  if (TEL.test(nota0)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const nota = nota0.slice(0, 500);
  if (nota.length < 10) return no("Cuéntales qué quieres hacer (al menos 10 letras).", "Tell them what you want done (at least 10 characters).");
  const fotos0 = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos0.length > 6) return no("Hasta 6 fotos.", "Up to 6 photos.");
  const sel = Array.isArray(f.negocios) ? [...new Set(f.negocios.map(String))] : [];
  if (!sel.length) return no("Elige al menos un taller.", "Pick at least one shop.");
  // A cuántos talleres va: Configuración (sol_pq_n), nunca más de 3.
  const n = Math.min(3, await valor("sol_pq_n"));
  if (sel.length > n) return no(`Hasta ${n} talleres.`, `Up to ${n} shops.`);
  const z = Number.isInteger(f.z) && (f.z as number) >= 0 && (f.z as number) <= 2 ? (f.z as number) : null;
  let numero = "", B: string[] = [], millasTr: Record<string, string> | null = null;
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    // Un candado por persona (como el de las urgencias): dos toques seguidos no crean dos cotizaciones ni pasan los topes.
    await c.query(`select pg_advisory_xact_lock(hashtext('pq:' || $1::text))`, [userId]);
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    const s = await origenPq(c, f.negocio, f.svc);
    if (!s || s.bstatus !== "active" || rubroDe(s.cat) !== "auto") return no("Ese servicio ya no está.", "That service is no longer available.");
    if (s.pausa) return no(PAUSA_COT.es, PAUSA_COT.en);
    if (!admitePq("auto", s.k, s)) return no("Ese servicio no se cotiza con varios talleres.", "That service cannot be quoted by several shops.");
    // C-2b · La forma la dice el perfil del servicio (del servidor): traslado (modo «tr») o flota; si no, la cotización de siempre.
    const modo: ModoAuto = s.pq === "traslado" ? "tr" : "pq";
    // Una abierta por servicio y persona: si ya la pediste y sigue abierta, se abre esa.
    const abierta = await abiertaDe(c, userId, modo, s.id, null, null);
    if (abierta) return { ok: true, numero: abierta };
    const T = await valores("sol_pq_abiertas", "sol_pq_dia"), cuenta = await cuentaPq(c, userId);
    if (cuenta.abiertas >= T.sol_pq_abiertas) return topePqAbiertas(T.sol_pq_abiertas);
    if (cuenta.hoy >= T.sol_pq_dia) return topePqDia(T.sol_pq_dia);
    // Lo que pide el perfil de la subcategoría del servicio (del servidor, nunca del cliente).
    const A = await askServicio(f.negocio, s.id, c);
    const pideFotos = A?.ask.fotos ?? "req", fotos = pideFotos === "no" ? [] : fotos0;
    if (pideFotos === "req" && !fotos.length) return no("Agrega al menos una foto.", "Add at least one photo.");
    const R = respuestasDe(f.resp, A?.preguntas ?? []);
    if (!R.ok) return R;
    // Flota: cuántos, de qué clases y cada cuánto, validado aquí.
    const flota = s.pq === "flota" ? flotaDe(f.flota) : null;
    if (s.pq === "flota" && !flota) return no("Dinos cuántos vehículos (1 a 200), de qué tipo y cada cuánto.", "Tell us how many vehicles (1 to 200), what type and how often.");
    // Traslado: fecha, si enciende y si rueda; la nota sin direcciones; el origen (con el negocio de la ficha) y el destino (sin negocio).
    let tr: { fecha: string; enc: boolean; rueda: boolean } | null = null, origen: Lugar | null = null, destino: Lugar | null = null;
    if (modo === "tr") {
      if (TR_CALLE.test(nota0)) return no(TR_AVISO_NOTA.es, TR_AVISO_NOTA.en);
      // Una fecha con forma pero imposible («2026-02-31») no llega a la base: ida y vuelta por Date UTC.
      const fecha = typeof f.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f.fecha) && fechaReal(f.fecha) ? f.fecha : null;
      if (!fecha || !(await c.query(`select 1 from cities ci where ci.id = $2 and $1::date between (now() at time zone ci.timezone)::date and (now() at time zone ci.timezone)::date + ${TR_DIAS}`, [fecha, s.city])).rowCount)
        return no(`Elige la fecha: de hoy a ${TR_DIAS} días.`, `Pick the date: from today up to ${TR_DIAS} days.`);
      if (typeof f.enc !== "boolean" || typeof f.rueda !== "boolean") return no("Dinos si el vehículo enciende y si rueda.", "Tell us whether the vehicle starts and rolls.");
      tr = { fecha, enc: f.enc, rueda: f.rueda };
      const eo = entradaLugar(f.origen), ed = entradaLugar(f.destino);
      if (!eo) return no("Dinos dónde se recoge el carro.", "Tell us where to pick up the car.");
      if (!ed) return no("Dinos a dónde se lleva el carro.", "Tell us where the car goes.");
      const lo = await lugarDe(c, userId, eo, f.negocio);
      if (!lo.ok) return lo;
      const ld = await lugarDe(c, userId, ed, undefined, { zipCentro: true });
      if (!ld.ok) return ld;
      origen = lo.lugar; destino = ld.lugar;
      // AUT-77 · El mismo lugar para recoger y entregar no es un traslado (menos de 80 m entre los dos puntos).
      if (Math.hypot((origen.lat - destino.lat) * 111320, (origen.lng - destino.lng) * 111320 * Math.cos((origen.lat * Math.PI) / 180)) < 80) return no("El carro ya está ahí: elige otro lugar de entrega.", "The car is already there: choose another drop-off place.");
    }
    const u = await suyo(c, userId, f.negocio, "auto", A?.ask.veh ?? "req", flota ? null : z);
    if (!u.ok) return u;
    // Los elegidos, contra los candidatos de este momento (dentro de la transacción: tope del día, pausa, plan, vehículo, la zona del origen y las clases).
    const C = await candAuto(c, userId, f.negocio, s.id, "pq", u.veh || flota ? null : z, { origen: origen ? { lat: origen.lat, lng: origen.lng, texto: origen.texto } : null, clases: clasesFlota(flota) });
    const elegidos = sel.map((id) => C.find((x) => x.id === id));
    if (elegidos.some((x) => !x)) return SIN_TALLER;
    numero = `Q-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    // z: el tamaño elegido sin vehículo guardado (para volver a calcular los candidatos al mandarla otra vez).
    const form = { clave: f.clave, svc: s.name, k: s.k, origen: s.id, nota, cuando: "sem", veh: u.veh, z: u.veh || flota ? null : z,
      ...(A?.ask.seguro && typeof f.seguro === "boolean" ? { seguro: f.seguro } : {}), ...(tr ? { tr } : {}), ...(flota ? { flota } : {}) };
    // Respuestas, placa y VIN en sus columnas (el borrado de cuenta las anula); la placa y el VIN, solo si el perfil los pide. Un traslado: el origen en
    // address_*, el destino en tow_dest y dest_geom (sus columnas: el borrado de cuenta las anula; nunca dentro de form).
    const pv = pidePlacaVin(A) ? u.pv : { placa: null, vin: null };
    const id = (await c.query<{ id: string }>(
      `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, respond_by, customer_answers, customer_plate, customer_vin,
                                     address_text, address_ref, address_geom, tow_dest, dest_geom)
       values ($1, $9, $2, $3, 'NEG-AUTO', 'auto', $4::uuid, $5::jsonb, now() + make_interval(hours => ${cfgSql("sol_pq_h")}), $6::jsonb, $7, $8,
               $10, $11, case when $12::float8 is not null then st_setsrid(st_point($12::float8, $13::float8), 4326)::geography end,
               $14, case when $15::float8 is not null then st_setsrid(st_point($15::float8, $16::float8), 4326)::geography end) returning id::text`,
      [numero, userId, s.city, u.veh?.id ?? null, JSON.stringify(form), R.v ? JSON.stringify(R.v) : null, pv.placa, pv.vin, modo,
       origen?.texto ?? null, origen?.ref ?? null, origen?.lng ?? null, origen?.lat ?? null, destino?.texto ?? null, destino?.lng ?? null, destino?.lat ?? null])).rows[0]!.id;
    let k = 0;
    for (const x of elegidos) await c.query(`insert into request_targets (request_id, business_id, item_id, sort) values ($1::bigint, $2, $3::bigint, $4)`, [id, x!.id, x!.item, k++]);
    if (fotos.length) {
      const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
      if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    B = elegidos.map((x) => x!.id);
    if (modo === "tr") millasTr = await millasZona(c, B, origen);
    return { ok: true, numero };
  });
  if (r.ok && numero) await avisarPq(userId, numero, B, millasTr);
  return r;
}

/* ── C-2a · Preguntar por una pieza (pz) a hasta 3 negocios de piezas (repuestos nuevos y yonke). El mismo motor que cotizar un trabajo de Auto:
   candidatos (candAuto con modo pz), candado por persona con la MISMA llave que pq (los topes de los dos se cuentan juntos), una abierta por servicio,
   topes por persona (sol_pq_abiertas, sol_pq_dia), a cuántos va (sol_pq_n, nunca más de 3), interruptor global (sol_pz) y plazo de respuesta (sol_pz_h).
   Comparado con car-part.com, LKQ y eBay Motors (pieza por vehículo o VIN, condición y garantía) y AutoZone (apartar y recoger en la tienda). La
   pregunta «va a la tienda»: no guarda casa, dirección ni punto. El VIN va en su columna (customer_vin), nunca en form. ── */
export async function candidatosPz(userId: string | null, negocio: string, svc: string, z: number | null = null): Promise<CandPq[]> {
  if (!/^\d{1,18}$/.test(svc) || typeof negocio !== "string") return [];
  const o = await origenPq(db(), negocio, svc);
  const ll = !!o && admiteLlanta(o);
  if (!o || rubroDe(o.cat) !== "auto" || !(admitePz(o) || ll) || o.pausa || o.bstatus !== "active" || (await valor("sol_pz")) !== 1) return [];
  return candAuto(db(), userId, negocio, svc, ll ? "llanta" : "pz", z);
}

/* Lo que manda la persona: qué pieza (3-80), número de parte (hasta 40), lado o posición (lista cerrada), VIN (opcional, validado), nota (hasta 300),
   hasta 4 fotos, las respuestas a las preguntas del servicio y, sin vehículo guardado, el tamaño (z). */
export type PzIn = { negocio: string; svc: string; negocios: string[]; pieza: string; parte?: string | null; lado?: string | null; vin?: string | null; nota?: string | null;
  fotos?: string[]; clave: string; resp?: string[]; z?: number | null;
  /* C-2b · Llantas por medida (servicio con svc_attrs.pm): la medida (obligatoria; se normaliza), cuántas (1 a LL_TOPE) y nueva, usada o cualquiera.
     Con llanta, pieza, parte y lado no se leen: la pieza la escribe el servidor («Llanta 225/65R17»). */
  medida?: string | null; n?: number; pref?: string | null };
const PZ_APAGADO = no("Por ahora no se puede preguntar por una pieza en la app.", "Asking for a part in the app is not available right now.");
const SIN_TIENDA_PZ = no("Uno de esos negocios ya no recibe preguntas por piezas. Elige otro.", "One of those businesses no longer takes part requests. Pick another.");
const topePzAbiertas = (n: number) => no(`Ya tienes ${n} cotizaciones o preguntas por piezas abiertas. Espera sus respuestas o cancela una para pedir otra.`, `You already have ${n} open quote or part requests. Wait for their replies or cancel one to send another.`);
const topePzDia = (n: number) => no(`Llegaste a ${n} cotizaciones o preguntas por piezas hoy. Vuelve a intentarlo mañana.`, `You reached ${n} quote or part requests today. Try again tomorrow.`);
const largo = (x: string) => [...x].length;
const limpio = (x: unknown) => String(x ?? "").trim().replace(/\s+/g, " ");

export async function pedirPz(userId: string, f: PzIn): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !/^\d{1,18}$/.test(String(f?.svc)) || typeof f.negocio !== "string") return no("Revisa tu solicitud y vuelve a intentarlo.", "Check your request and try again.");
  try {
    return await pedirPzTx(userId, f);
  } catch (e) {
    // Dos toques con la misma clave al mismo tiempo: el índice único deja pasar uno; el otro recibe la que ya existe.
    if (!claveRepetida(e)) throw e;
    const ya = await yaPorClave(userId, f.clave);
    if (!ya) throw e;
    return { ok: true, numero: ya };
  }
}

async function pedirPzTx(userId: string, f: PzIn): Promise<Res<{ numero: string }>> {
  if ((await valor("sol_pz")) !== 1) return PZ_APAGADO;
  // Lo que ya venció deja de contar como abierta.
  await vencerSolicitudes({ userId });
  // C-2b · ¿Es «preguntar precio» de llantas? Lo dice el servicio (svc_attrs.pm) en la base; dentro de la transacción se vuelve a mirar.
  const o0 = await origenPq(db(), f.negocio, f.svc), ll = !!o0 && admiteLlanta(o0);
  let llanta: { medida: string; n: number; pref: string } | null = null;
  if (ll) {
    const medida = normalizarMedida(f.medida), nL = cantidadEntrada(f.n), pref = (LL_PREF as readonly string[]).includes(String(f.pref)) ? String(f.pref) : null;
    if (!medida) return no("Dinos la medida de tus llantas: está en el costado (por ejemplo, 225/65R17).", "Tell us your tire size: it is on the sidewall (for example, 225/65R17).");
    if (!(Number.isInteger(nL) && nL >= 1 && nL <= LL_TOPE)) return no(`Elige de 1 a ${LL_TOPE} llantas.`, `Choose 1 to ${LL_TOPE} tires.`);
    if (!pref) return no("Elige si las quieres nuevas, usadas o te da igual.", "Choose new, used or either.");
    llanta = { medida, n: nL, pref };
  }
  const pieza = llanta ? piezaLlanta(llanta.medida) : limpio(f.pieza), parte = llanta ? "" : limpio(f.parte), nota = limpio(f.nota);
  if (largo(pieza) < PZ_PIEZA.min || largo(pieza) > PZ_PIEZA.max) return no(`Dinos qué pieza buscas (de ${PZ_PIEZA.min} a ${PZ_PIEZA.max} letras).`, `Tell us which part you need (${PZ_PIEZA.min} to ${PZ_PIEZA.max} characters).`);
  if (largo(parte) > PZ_PARTE_MAX) return no(`El número de parte, hasta ${PZ_PARTE_MAX} letras.`, `The part number, up to ${PZ_PARTE_MAX} characters.`);
  if (largo(nota) > PZ_NOTA_MAX) return no(`La nota, hasta ${PZ_NOTA_MAX} letras.`, `The note, up to ${PZ_NOTA_MAX} characters.`);
  if (TEL.test(pieza) || TEL.test(parte) || TEL.test(nota)) return no("Por seguridad, sin teléfonos en tu pregunta.", "For safety, no phone numbers in your request.");
  const lado = llanta || f.lado == null || f.lado === "" ? null : (PZ_LADOS as readonly string[]).includes(String(f.lado)) ? String(f.lado) : undefined;
  if (lado === undefined) return no("Elige el lado de la lista.", "Pick the side from the list.");
  // El VIN, sin espacios ni guiones y en mayúsculas; su dígito verificador lo revisa vin_valido() de la base (la misma cuenta que la columna).
  const vin = f.vin == null || f.vin === "" ? "" : String(f.vin).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const VIN_MAL = no("Ese VIN no es válido: revisa las 17 letras y números (sin I, O ni Q).", "That VIN is not valid: check the 17 letters and numbers (no I, O or Q).");
  if (f.vin != null && f.vin !== "" && vin.length !== 17) return VIN_MAL;
  const fotos0 = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos0.length > PZ_FOTOS_MAX) return no(`Hasta ${PZ_FOTOS_MAX} fotos.`, `Up to ${PZ_FOTOS_MAX} photos.`);
  const sel = Array.isArray(f.negocios) ? [...new Set(f.negocios.map(String))] : [];
  if (!sel.length) return no("Elige al menos un negocio.", "Pick at least one business.");
  const n = Math.min(3, await valor("sol_pq_n"));
  if (sel.length > n) return no(`Hasta ${n} negocios.`, `Up to ${n} businesses.`);
  const z = Number.isInteger(f.z) && (f.z as number) >= 0 && (f.z as number) <= 2 ? (f.z as number) : null;
  let numero = "", B: string[] = [];
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    // El mismo candado por persona que cotizar (llave «pq:»): dos toques seguidos no crean dos preguntas ni pasan los topes, que se cuentan juntos.
    await c.query(`select pg_advisory_xact_lock(hashtext('pq:' || $1::text))`, [userId]);
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    if (vin && !(await c.query<{ v: boolean }>(`select vin_valido($1) as v`, [vin])).rows[0]?.v) return VIN_MAL;
    const s = await origenPq(c, f.negocio, f.svc);
    if (!s || s.bstatus !== "active" || rubroDe(s.cat) !== "auto") return no("Ese servicio ya no está.", "That service is no longer available.");
    if (s.pausa) return no(PAUSA_COT.es, PAUSA_COT.en);
    if (admiteLlanta(s) !== !!llanta) return no("Ese servicio cambió. Vuelve a abrirlo.", "That service changed. Open it again.");
    if (!admitePz(s) && !llanta) return no("Ese servicio no recibe preguntas por piezas.", "That service does not take part requests.");
    // Una abierta por servicio, persona y pieza: si ya preguntaste por esa misma pieza y sigue abierta, se abre esa; otra pieza va aparte (con los topes).
    const abierta = await abiertaDe(c, userId, "pz", s.id, pieza, null);
    if (abierta) return { ok: true, numero: abierta };
    const T = await valores("sol_pq_abiertas", "sol_pq_dia"), cuenta = await cuentaPq(c, userId);
    if (cuenta.abiertas >= T.sol_pq_abiertas) return topePzAbiertas(T.sol_pq_abiertas);
    if (cuenta.hoy >= T.sol_pq_dia) return topePzDia(T.sol_pq_dia);
    // Lo que pide el perfil de la subcategoría del servicio (del servidor, nunca del cliente).
    const A = await askServicio(f.negocio, s.id, c);
    const pideFotos = A?.ask.fotos ?? "opt", fotos = pideFotos === "no" ? [] : fotos0;
    if (pideFotos === "req" && !fotos.length) return no("Agrega al menos una foto de la pieza.", "Add at least one photo of the part.");
    const R = respuestasDe(f.resp, A?.preguntas ?? []);
    if (!R.ok) return R;
    const u = await suyo(c, userId, f.negocio, "auto", A?.ask.veh ?? "req", z);
    if (!u.ok) return u;
    // Los elegidos, contra los candidatos de este momento (dentro de la transacción: tope del día, pausa, plan y vehículo).
    const C = await candAuto(c, userId, f.negocio, s.id, llanta ? "llanta" : "pz", u.veh ? null : z);
    const elegidos = sel.map((id) => C.find((x) => x.id === id));
    if (elegidos.some((x) => !x)) return SIN_TIENDA_PZ;
    numero = `Z-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    const form = { clave: f.clave, svc: s.name, k: s.k, origen: s.id, pieza, parte: parte || null, lado, nota, cuando: "sem", veh: u.veh, z: u.veh ? null : z,
      ...(llanta ? { medida: llanta.medida, n: llanta.n, pref: llanta.pref } : {}) };
    // El VIN que escribe la persona, o la copia del vehículo si el perfil la pide; la placa, solo si el perfil la pide. En sus columnas (el borrado
    // de cuenta las anula), nunca en form.
    const pv = pidePlacaVin(A) ? u.pv : { placa: null, vin: null };
    const id = (await c.query<{ id: string }>(
      `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, respond_by, customer_answers, customer_plate, customer_vin)
       values ($1, 'pz', $2, $3, 'NEG-AUTO', 'auto', $4::uuid, $5::jsonb, now() + make_interval(hours => ${cfgSql("sol_pz_h")}), $6::jsonb, $7, $8) returning id::text`,
      [numero, userId, s.city, u.veh?.id ?? null, JSON.stringify(form), R.v ? JSON.stringify(R.v) : null, pv.placa, vin || pv.vin])).rows[0]!.id;
    let k = 0;
    for (const x of elegidos) await c.query(`insert into request_targets (request_id, business_id, item_id, sort) values ($1::bigint, $2, $3::bigint, $4)`, [id, x!.id, x!.item, k++]);
    if (fotos.length) {
      const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
      if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    B = elegidos.map((x) => x!.id);
    return { ok: true, numero };
  });
  if (r.ok && numero) {
    const cl = (await db().query<{ n: string }>(`select nullif(first_name, '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" };
    for (const b of B) await (await import("./avisos")).avisarNegocio(b, "biz_pz", { cliente: cl, ...(await plazoPz()) }, { href: `/panel/${b}/hoy?det=sol:${numero}`, ref: ["request", numero] });
  }
  return r;
}

/* ── Emergencia 24/7: un solo motor para Hogar y Auto. Diseño neg-hogar-mas.js (Hogar) y, para Auto, como Urgently y Honk (la grúa o el auxilio
   que llega a donde está el carro; el candidato ve la zona y las millas, el punto exacto solo el que acepta) y el despacho de Uber (los más cerca
   primero, el primero que acepta la toma). A los Pro con 24/7 que hacen ese trabajo y llegan al lugar; el primero que acepta la toma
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
export { EMER_AUTO };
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
const NADIE_AUTO = { ...no("Ningún negocio Pro 24/7 llega ahora a donde estás.", "No Pro 24/7 business can reach you right now."), directo: true as const };

export type CandEm = { id: string; nombre: string; foto: string | null; telefono: string | null; item: string; salida: number; recargo: number; eta: number; millas: number | null };
const NO_FALLO = (rid: "$4" | "$6") => `not exists (select 1 from request_targets ff where ff.request_id = ${rid}::bigint and ff.business_id = b.id and ff.fell_at is not null)`;
/* AUT-75 · Un servicio de grúa sin marcar para qué auxilio es. El que viene de un sugerido no sale: el catálogo ya dice para qué es cada uno (1375), y sin marca no es ninguna de las cinco
   urgencias o el negocio la quitó. El que escribió el negocio vale por su especialidad solo si esa especialidad es de un único tipo (la de auxilio en carretera es de tres: «Paso de corriente» no
   es una goma) y es el único suyo de grúa en ella. En lo demás no se adivina con el más barato: no sale hasta que lo marque, y el panel se lo dice. $4 = las especialidades del tipo pedido que son
   solo de él (SOLO_DE). La misma regla, para la ficha y el panel: gruaSinMarcarVale. */
const SOLO_DE = (ek: string): string[] => EMER_AUTO[ek]![2].filter((x) => Object.values(EMER_AUTO).filter((t) => t[2].includes(x)).length === 1);
const GRUA_SIN_MARCAR = `i.template_id is null and item_subcategoria(i.id) = any($4::text[]) and not exists (select 1 from items g where g.business_id = i.business_id and g.id <> i.id and g.module = 'svc' and g.svc_kind = 'grua'
  and g.removed_at is null and g.sell and g.status = 'live' and item_subcategoria(g.id) = item_subcategoria(i.id) and (g.template_id is null or coalesce(g.svc_attrs->>'sym', '') like '%"u:%') and ${CONTROL_OK("g")} and ${CON_PRECIO_CATALOGO("g")})`;
type GruaVista = { id: string; tpl: string | null; sub: string | null; a: unknown };
export const marcasU = (a: unknown): string[] => { const z = (a as { sym?: unknown } | null)?.sym; return Array.isArray(z) ? z.map(String).filter((x) => x.startsWith("u:")) : []; };
export const gruaSinMarcarVale = (s: GruaVista, vivas: GruaVista[]): boolean =>
  !s.tpl && !!s.sub && Object.keys(EMER_AUTO).some((ek) => SOLO_DE(ek).includes(s.sub!)) && vivas.filter((g) => g.sub === s.sub && (!g.tpl || marcasU(g.a).length > 0)).length <= 1; // `vivas` la trae a ella: es la única
type PuntoEm = { lat: number; lng: number; ciudad: string | null };
/* `de`: la solicitud que vuelve a salir. Su casa (no la que hoy sea la de siempre) y sin quien ya la tomó y no fue (request_targets.fell_at). `techo`: sale sola, y solo a quien hoy no pide más. */
async function candEm(c: Q, userId: string, ek: string, punto?: PuntoEm | null, de: { rid: string; casa: string | null; techo?: number | null } | null = null): Promise<CandEm[]> {
  const r = rubroEm(ek);
  if (!r) return [];
  if (r === "auto") {
    // Auto: activos, Pro, con 24/7, con ubicación, de la misma ciudad que el punto, cuya zona lo cubre y con un servicio de grúa vivo, con precio de salida, que atiende
    // ese tipo (sus claves «u:»; sin ninguna, los de sus subcategorías). Los más cerca primero, luego el tiempo estimado; como mucho sol_em_max_neg.
    if (!punto?.ciudad) return [];
    return (await c.query<CandEm>(
      `with p as (select st_setsrid(st_point($1::float8, $2::float8), 4326)::geography as g)
       select b.id, b.name as nombre, ${FOTO_NEG} as foto, b.phone as telefono, i.id::text as item, i.price_cents as salida, coalesce((i.svc_attrs->>'sur')::int, 0) as recargo,
              coalesce(t.emergency_eta_min, 60) as eta, round((ST_Distance(p.g, b.geo_publico) / 1609.344)::numeric, 1)::float as millas
         from p, businesses b join trade_settings t on t.business_id = b.id join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id
         join lateral (select i.id, i.price_cents, i.svc_attrs from items i
                        where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'grua' and i.removed_at is null and i.sell and i.status = 'live' and i.price_cents > 0 and ${CONTROL_OK("i")}
                          and case when exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(i.svc_attrs->'sym') = 'array' then i.svc_attrs->'sym' else '[]'::jsonb end) s where s like 'u:%')
                                   then i.svc_attrs->'sym' ? $3 else ${TIENE_SUB_A_LA_VISTA("b", "$4")} and ${GRUA_SIN_MARCAR} end
                        order by (coalesce(i.svc_attrs->'sym', '[]'::jsonb) ? $3) desc, i.price_cents limit 1) i on true
        where b.category_id = 'NEG-AUTO' and b.status = 'active' and t.h24 and coalesce(st.plan, 'free') = 'pro' and b.geo is not null and b.city_id = $5 and ${ATIENDE_HOY}
          and ST_DWithin(p.g, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344) and ${NO_FALLO("$6")} and ($7::int is null or i.price_cents <= $7::int) and ${SIN_SOLTAR_DE_MAS("b.id")}
        order by millas, eta, b.id limit ${cfgSql("sol_em_max_neg")}`, [punto.lng, punto.lat, ek, SOLO_DE(ek), punto.ciudad, de?.rid ?? null, de?.techo ?? null])).rows;
  }
  const e = EMER[ek]!;
  return (await c.query<CandEm>(
    `with casa as (select ${PUNTO_CASA("a")} as geo, a.city_id, ${ESTADO_DIR("a")} as estado from user_homes h join user_addresses a on a.id = h.address_id where h.user_id = $1 and case when $5::uuid is null then h.removed_at is null and a.removed_at is null else h.id = $5::uuid end order by h.is_default desc, h.created_at desc limit 1)
     select b.id, b.name as nombre, ${FOTO_NEG} as foto, b.phone as telefono, i.id::text as item, i.price_cents as salida, coalesce((i.svc_attrs->>'sur')::int, 0) as recargo, coalesce(t.emergency_eta_min, 60) as eta,
            (select round((ST_Distance(a.geo, b.geo_publico) / 1609.344)::numeric, 1)::float from casa a where a.geo is not null and b.geo_publico is not null) as millas
       from businesses b join trade_settings t on t.business_id = b.id join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id
       join lateral (select i.id, i.price_cents, i.svc_attrs from items i where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'emer' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}
                       and not exists (select 1 from casa a where not articulo_en_estado(i.id, a.estado))
                       and (not (i.svc_attrs ? 'sym') or i.svc_attrs->'sym' ? $2) order by i.price_cents limit 1) i on true
      where b.category_id = 'NEG-HOGAR' and b.status = 'active' and t.h24 and coalesce(st.plan, 'free') = 'pro' and ${TIENE_SUB_A_LA_VISTA("b", "$3")}
        and ${ATIENDE_HOY} and exists (select 1 from casa a where ${LLEGA("b", "a.geo")}) and ${NO_FALLO("$4")} and ($6::int is null or i.price_cents <= $6::int) and ${SIN_SOLTAR_DE_MAS("b.id")}
      order by eta, salida limit ${cfgSql("sol_em_max_neg")}`, [userId, ek, e[2], de?.rid ?? null, de?.casa ?? null, de?.techo ?? null])).rows;
}
/* Para la pantalla: los candidatos de un tipo. En Auto hace falta el punto (sin él, ninguno: la pantalla lo pide primero). */
export async function candidatosEm(userId: string | null, ek: string, punto?: PuntoEm | null): Promise<CandEm[]> { return userId && rubroEm(ek) ? candEm(db(), userId, ek, punto) : []; }

/* H-1b · «LLAMA DIRECTO»: a quién llamar cuando la urgencia no salió (ningún Pro llega, nadie aceptó o el tope del día). Como la lista de emergencias de
   Angi, pero llama la persona: al negocio no le llega nada (ni solicitud, ni aviso, ni el lugar). Negocios activos con 24/7 encendido, de una subcategoría
   que hace ese trabajo (EMER / EMER_AUTO), con teléfono, con punto y con el lugar dentro de su zona, sin mirar el plan. No sale quien dejó de
   dar servicio, el que el equipo cerró un tiempo ni el que cerró hoy. Del más cerca al más lejos, hasta
   LLAMAR_MAX. No es el despacho (candEm), que tiene sus propias reglas; quién atiende hoy se mira igual en los dos (ATIENDE_HOY). Sale solo id, nombre, foto, teléfono y millas enteras. `menos`: los que ya están en la lista. */
export type ParaLlamar = { id: string; nombre: string; foto: string | null; telefono: string; millas: number };
const LLAMAR_MAX = 5;
type Punto = { lat: number; lng: number };
async function llamarDesde(ek: string, p: Punto | null | undefined, menos: string[] = []): Promise<ParaLlamar[]> {
  const r = rubroEm(ek);
  if (!r || p?.lat == null || p.lng == null) return [];
  return (await db().query<ParaLlamar>(
    `with p as (select st_setsrid(st_point($1::float8, $2::float8), 4326)::geography as g)
     select b.id, b.name as nombre, ${FOTO_NEG} as foto, b.phone as telefono, round((ST_Distance(p.g, b.geo_publico) / 1609.344)::numeric)::int as millas
       from p, businesses b join trade_settings t on t.business_id = b.id join cities ci on ci.id = b.city_id
      where b.category_id = $3 and b.status = 'active' and t.h24 and b.subcategory_ids && $4::text[] and b.phone is not null and not (b.id = any($5::text[]))
        and ST_DWithin(p.g, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344)
        and ${SUBS_A_LA_VISTA("b")} && $4::text[] and ${ATIENDE_HOY}
      order by ST_Distance(p.g, b.geo_publico), b.id limit ${LLAMAR_MAX}`, [p.lng, p.lat, MOTOR_EM[r].cat, MOTOR_EM[r].tipos[ek]![2], menos])).rows;
}
/* Al pedir: desde la casa de la persona (la misma del despacho) o, en Auto, desde el punto del carro que ya pasó por lugarDe. */
export async function paraLlamarEm(userId: string | null, ek: string, punto?: Punto | null): Promise<ParaLlamar[]> {
  const r = rubroEm(ek);
  if (!userId || !r) return [];
  if (MOTOR_EM[r].lugar === "punto") return llamarDesde(ek, punto);
  const casa = (await db().query<Punto>(
    `select st_y(a.geo::geometry) as lat, st_x(a.geo::geometry) as lng from user_homes h join user_addresses a on a.id = h.address_id
      where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId])).rows[0];
  return llamarDesde(ek, casa);
}
/* En una urgencia que nadie aceptó: solo a quien la pidió, desde el lugar de ESA solicitud y sin repetir a los Pro que ya la recibieron. */
export async function paraLlamarDe(userId: string | null, numero: string): Promise<ParaLlamar[]> {
  if (!userId || !/^E-\d{1,10}$/.test(numero)) return [];
  const s = (await db().query<{ ek: string; lat: number | null; lng: number | null; ya: string[] }>(
    `select coalesce(r.form->>'ek', '') as ek, st_y(l.g::geometry) as lat, st_x(l.g::geometry) as lng, array(select t.business_id from request_targets t where t.request_id = r.id) as ya
       from service_requests r left join lateral (select coalesce(r.address_geom, (select a.geo from user_homes h join user_addresses a on a.id = h.address_id where h.id = r.home_id and h.user_id = r.user_id)) as g) l on true
      where r.user_id = $1 and r.number = $2 and r.mode = 'em' and r.status = 'nobody'`, [userId, numero])).rows[0];
  return s && s.lat != null && s.lng != null ? llamarDesde(s.ek, { lat: Number(s.lat), lng: Number(s.lng) }, s.ya) : [];
}

/* Cuántas urgencias de ese rubro (Hogar o Auto) pidió la persona en el último día, contando cada «mandar otra vez» (form.re guarda cuándo se reenvió).
   El tope (sol_em_dia) vale igual para los dos rubros, cada uno con su cuenta. */
async function urgenciasHoy(c: Q, userId: string, rubro: RubroEm): Promise<number> {
  return (await c.query<{ n: number }>(
    `select coalesce(sum((r.created_at > now() - interval '1 day')::int
              + (select count(*) from jsonb_array_elements_text(case when jsonb_typeof(r.form->'re') = 'array' then r.form->'re' else '[]'::jsonb end) x where x::timestamptz > now() - interval '1 day')), 0)::int as n
       from service_requests r where r.user_id = $1 and r.mode = 'em' and r.rubro = $2 and r.updated_at > now() - interval '1 day'`, [userId, rubro])).rows[0]!.n;
}
const topeDia = (n: number, rubro: RubroEm) => ({ ...(rubro === "auto"
  ? no(`Llegaste a ${n} urgencias de auto hoy. Si es grave, llama al 911 o a un negocio directo.`, `You reached ${n} roadside requests today. If it is serious, call 911 or a business directly.`)
  : no(`Llegaste a ${n} urgencias del hogar hoy. Si es grave, llama al 911 o a un negocio directo.`, `You reached ${n} home emergency requests today. If it is serious, call 911 or a business directly.`)), directo: true as const });
/* La salida subió desde que la vio: no se crea ni se manda nada hasta que diga que sí con el precio de ahora. */
const subio = (precio: PrecioCambio) => ({ ...no("El precio de salida cambió y no se mandó nada. Mira el de ahora y dinos si la mandas.", "The call-out price changed and nothing was sent. See the new one and tell us if you want to send it."), precio });
const NADIE_HOGAR = { ...no("Ningún negocio Pro 24/7 llega ahora a tu casa para esto.", "No Pro 24/7 business can reach your home for this right now."), directo: true as const };

/* H-2 · Lo que se pregunta en una urgencia de Hogar, siempre opcional: las preguntas y el aviso del sugerido «emer» de la primera
   especialidad de ese tipo que los tenga (mismo orden que EMER). Sin catálogo encendido no se pregunta nada. */
export type PideEm = { preguntas: Bi[]; aviso?: Bi };
export async function pideEm(ek: string, c: Q = db()): Promise<PideEm> {
  const subs = EMER[ek]?.[2];
  if (!subs) return { preguntas: [] };
  const L = (await c.query<{ q: Bi[]; aviso: Bi | null }>(
    `select t.questions as q, t.notice as aviso from service_templates t join subcategorias_vivas s on s.id = t.subcategory_id join categories k on k.id = s.category_id and k.catalog_on
      where t.subcategory_id = any($1::text[]) and t.svc_kind = 'emer' and t.status = 'on' order by array_position($1::text[], t.subcategory_id), t.sort, t.id`, [subs])).rows;
  const preguntas = (L.find((x) => x.q?.length)?.q ?? []).slice(0, 3).map((q) => ({ es: q.es, en: q.en || q.es }));
  const a = L.find((x) => x.aviso?.es)?.aviso;
  return { preguntas, ...(a ? { aviso: { es: a.es, en: a.en || a.es } } : {}) };
}

/* La urgencia viva de esa persona: se está buscando quién vaya, o ya va alguien. Solo lee lo suyo. */
export async function urgenciaAbierta(userId: string | null): Promise<{ numero: string; svc: Bi; va: boolean } | null> {
  if (!userId) return null;
  return (await db().query<{ numero: string; svc: Bi; va: boolean }>(
    `select r.number as numero, r.form->'svc' as svc, r.status = 'taken' as va from service_requests r left join operations o on o.id = r.operation_id
      where r.user_id = $1 and r.mode = 'em' and ((r.status = 'sent' and r.respond_by > now()) or (r.status = 'taken' and o.status = 'confirmed')) order by r.created_at desc limit 1`, [userId])).rows[0] ?? null;
}
export type EmIn = { ek: string; nota?: string; acceso?: string; fotos?: string[]; clave: string;
  resp?: string[]; // H-2 · respuestas a las preguntas de la urgencia (Hogar), por posición; todas opcionales
  /* Auto: dónde está el carro (mapa o dirección, con referencia corta), el vehículo (uno suyo; si no llega, el de siempre) y el destino del remolque. */
  lugar?: EntradaLugar | null; veh?: string | null; dest?: string | null;
  visto?: VistoEm | null }; // el rango de salida que enseñaba la pantalla, en centavos: solo para parar si subió
export async function pedirEm(userId: string, f: EmIn): Promise<Res<{ numero: string }>> {
  const rubro = rubroEm(f?.ek);
  if (!UUID.test(String(f?.clave)) || !rubro) return no("Elige qué pasa.", "Pick what is going on.");
  const tipo = MOTOR_EM[rubro].tipos[f.ek]!;
  const nota = String(f.nota ?? "").trim().replace(/\s+/g, " ").slice(0, 300), acceso = rubro === "hogar" ? String(f.acceso ?? "").trim().slice(0, 80) : "";
  const dest = rubro === "auto" ? String(f.dest ?? "").trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (TEL.test(nota) || TEL.test(acceso) || TEL.test(dest)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const fotos = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos.length > 3) return no("Hasta 3 fotos.", "Up to 3 photos.");
  const resp = rubro === "hogar" ? respuestasDe(f.resp, (await pideEm(f.ek)).preguntas) : { ok: true as const, v: null };
  if (!resp.ok) return { ok: false, msg: resp.msg };
  const entrada = rubro === "auto" ? entradaLugar(f.lugar) : null;
  if (rubro === "auto" && !entrada) return no("Dinos dónde está tu carro.", "Tell us where your car is.");
  const visto = vistoEm(f.visto);
  let numero = "", L: CandEm[] = [], puntoEm: { lat: number; lng: number } | null = null;
  const r = await laQueYaExiste(userId, f.clave, () => tx(async (c): Promise<Res<{ numero: string }>> => {
    // Un candado por persona: dos toques seguidos no crean dos urgencias (se libera al terminar la transacción).
    await c.query(`select pg_advisory_xact_lock(hashtext('em:' || $1::text))`, [userId]);
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    // Una emergencia abierta a la vez por rubro (Hogar y Auto cuentan aparte): si ya hay una de ese rubro buscando, se abre esa.
    const abierta = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and mode = 'em' and rubro = $2 and status = 'sent' and respond_by > now()`, [userId, rubro])).rows[0];
    if (abierta) return { ok: true, numero: abierta.number };
    const conCita = await urgenciaConCita(c, userId, rubro); // o la que ya tiene quien vaya
    if (conCita) return { ok: true, numero: conCita };
    // El tope por persona y día vale para los dos rubros (MOTOR_EM), contando los reenvíos.
    const tope = await valor("sol_em_dia");
    if ((await urgenciasHoy(c, userId, rubro)) >= tope) return topeDia(tope, rubro);
    if (rubro === "auto") {
      const l = await lugarDe(c, userId, entrada!);
      if (!l.ok) return l;
      const v = (await c.query<{ id: string; t: string; y: string; make: string; md: string; mi: number | null }>(
        `select id::text, year::text as y, make, model as md, mileage as mi from user_vehicles where user_id = $1 and removed_at is null and ($2::uuid is null or id = $2::uuid)
          order by is_default desc, created_at desc limit 1`, [userId, f.veh && UUID.test(String(f.veh)) ? f.veh : null])).rows[0] ?? null;
      if (v) v.t = vehiculoTexto(v.y, v.make, v.md);
      if (f.veh && !v) return no("Ese vehículo no está en tu cuenta.", "That vehicle is not in your account.");
      L = await candEm(c, userId, f.ek, l.lugar);
      puntoEm = { lat: l.lugar.lat, lng: l.lugar.lng };
      if (!L.length) return NADIE_AUTO;
      const sube = visto && subioEm(L, visto.hi);
      if (sube) return subio(sube);
      numero = `E-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
      // El lugar va en las columnas de la solicitud (el borrado de cuenta las anula), nunca dentro de form.
      // El destino del remolque también es dato personal: va en su columna (tow_dest), no en form.
      const form = { clave: f.clave, svc: { es: tipo[0], en: tipo[1] }, k: "grua", ek: f.ek, nota, cuando: "now", veh: v ? { t: v.t, mi: v.mi } : null };
      const id = (await c.query<{ id: string }>(
        `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, respond_by, address_text, address_ref, address_geom, tow_dest)
         values ($1, 'em', $2, $3, 'NEG-AUTO', 'auto', $4::uuid, $5::jsonb, now() + make_interval(mins => ${cfgSql("sol_em_min")}), $6, $7, st_setsrid(st_point($8::float8, $9::float8), 4326)::geography, nullif($10, '')) returning id::text`,
        [numero, userId, l.lugar.ciudad, v?.id ?? null, JSON.stringify(form), l.lugar.texto, l.lugar.ref, l.lugar.lng, l.lugar.lat, dest])).rows[0]!.id;
      let k = 0;
      for (const x of L) await c.query(`insert into request_targets (request_id, business_id, item_id, sort, precio_visto_cents) values ($1::bigint, $2, $3::bigint, $4, $5::int)`, [id, x.id, x.item, k++, x.salida]);
      if (fotos.length) {
        const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
        if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
      }
      return { ok: true, numero };
    }
    const casa = (await c.query<{ id: string; dir: string; tenure: string; city: string | null; sinPunto: boolean }>(
      `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure, a.city_id as city, ${PUNTO_CASA("a")} is null as "sinPunto" from user_homes h join user_addresses a on a.id = h.address_id
        where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId])).rows[0];
    if (!casa) return no("Agrega tu casa.", "Add your home.");
    L = await candEm(c, userId, f.ek);
    if (!L.length) return casa.sinPunto ? CASA_SIN_PUNTO : NADIE_HOGAR; // sin ubicar la casa no se sabe quién llega: se dice eso, no que nadie va
    const sube = visto && subioEm(L, visto.hi);
    if (sube) return subio(sube);
    const city = casa.city ?? (await c.query<{ c: string }>(`select city_id as c from businesses where id = $1`, [L[0]!.id])).rows[0]!.c;
    numero = `E-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    const form = { clave: f.clave, svc: { es: tipo[0], en: tipo[1] }, k: "emer", ek: f.ek, nota, acceso: acceso || null, cuando: "now", casa: { dir: casa.dir, tenure: casa.tenure } };
    const id = (await c.query<{ id: string }>(
      `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by, customer_answers) values ($1, 'em', $2, $3, 'NEG-HOGAR', 'hogar', $4::uuid, $5::jsonb, now() + make_interval(mins => ${cfgSql("sol_em_min")}), $6::jsonb) returning id::text`,
      [numero, userId, city, casa.id, JSON.stringify(form), resp.v ? JSON.stringify(resp.v) : null])).rows[0]!.id;
    let k = 0;
    for (const x of L) await c.query(`insert into request_targets (request_id, business_id, item_id, sort, precio_visto_cents) values ($1::bigint, $2, $3::bigint, $4, $5::int)`, [id, x.id, x.item, k++, x.salida]);
    if (fotos.length) {
      const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
      if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    return { ok: true, numero };
  }));
  // El aviso al negocio dice el tipo y las millas, nunca el lugar.
  // C-2b · Las millas del aviso, desde el centro de la zona del lugar (millasZona), no desde el punto exacto.
  const miEm = r.ok && numero && r.numero === numero ? await millasZona(db(), L.map((x) => x.id), puntoEm ?? { casa: userId }) : {};
  if (r.ok && numero && r.numero === numero) for (const x of L) await (await import("./avisos")).avisarNegocio(x.id, "biz_em", { que: { es: tipo[0], en: tipo[1] }, mi: miEm[x.id] ?? "—" }, { href: `/panel/${x.id}/hoy?det=sol:${numero}`, ref: ["request", numero] });
  return r;
}

/* El negocio acepta: gana el primero, y solo si sigue activo, Pro y con 24/7 y su aviso de esta ronda sigue vivo. Se crea la visita (confirmada, «va en camino») con el precio que
   vio la persona, o el de hoy si el negocio lo bajó (SALIDA_EM), leído después de ganar; sin depósito ni pasarela: se paga al negocio al terminar. En Auto el lugar se copia de la solicitud a la cita en la misma transacción. */
export async function aceptarEm(negocio: string, numero: string, actorId: string, entorno: string, alGuardar?: AlGuardar<{ ok: true; cita: string }>): Promise<Res<{ cita: string }>> {
  if (!/^E-\d{1,10}$/.test(numero)) return no("Esa emergencia no existe.", "That emergency does not exist.");
  await vencerEmergencias();
  let aviso: { uid: string; negocio: string; eta: number; otros: string[]; hora: string; cents: number } | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res<{ cita: string }>> => {
    const t = (await c.query<{ rid: string; tid: string; st: string }>(
      `select r.id::text as rid, t.id::text as tid, t.status as st from request_targets t join service_requests r on r.id = t.request_id where t.business_id = $1 and r.number = $2 and r.mode = 'em'`, [negocio, numero])).rows[0];
    if (!t) return no("Esa emergencia no existe.", "That emergency does not exist.");
    const pn = await puedeEmpezarNuevo({ negocio }, c); if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, "negocio") }; // Decisión DE
    if (t.st === "sent" && !(await c.query<{ bien: boolean }>(`select ${SIN_SOLTAR_DE_MAS("$1")} as bien`, [negocio])).rows[0]!.bien) {
      const n = await valor("em_suelta_n");
      return no(`Dejaste ${n} urgencias en las últimas 24 horas. Podrás tomar otra cuando la más vieja cumpla ese tiempo.`, `You dropped ${n} emergencies in the last 24 hours. You can take another once the oldest one is that old.`);
    }
    const gana = (await c.query<{ uid: string; home: string | null; veh: string | null; form: Record<string, unknown>; city: string; rubro: RubroEm }>(
      `update service_requests set accepted_business_id = $2, accepted_at = now(), status = 'taken', updated_at = now()
        where id = $1::bigint and accepted_business_id is null and status = 'sent' and respond_by > now()
          and exists (select 1 from request_targets t where t.request_id = $1::bigint and t.business_id = $2 and t.status = 'sent')
          and exists (select 1 from businesses b join trade_settings ts on ts.business_id = b.id left join business_stats_cache st on st.business_id = b.id
                       where b.id = $2 and b.status = 'active' and ts.h24 and coalesce(st.plan, 'free') = 'pro')
        returning user_id::text as uid, home_id::text as home, vehicle_id::text as veh, form, city_id as city, rubro`, [t.rid, negocio])).rows[0];
    if (!gana) {
      const x = (await c.query<{ st: string; acc: string | null; puede: boolean; abierta: boolean; vivo: boolean; dejo: boolean }>(
        `select r.status as st, r.accepted_business_id as acc, exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = $2 and t.fell_at is not null) as dejo, r.status = 'sent' and r.respond_by > now() as abierta,
                exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = $2 and t.status = 'sent') as vivo,
                exists (select 1 from businesses b join trade_settings ts on ts.business_id = b.id left join business_stats_cache st on st.business_id = b.id
                         where b.id = $2 and b.status = 'active' and ts.h24 and coalesce(st.plan, 'free') = 'pro') as puede
           from service_requests r where r.id = $1::bigint`, [t.rid, negocio])).rows[0]!;
      if (x.dejo) return no("Ya la habías tomado y no fuiste. Esta urgencia no te vuelve a salir.", "You already took it and did not go. This emergency will not come to you again.");
      if (x.st === "cancelled") return no("El cliente ya no la necesita.", "The customer no longer needs it.");
      if (x.acc) return no("Ya la tomó otro negocio.", "Another business already took it.");
      if (!x.puede) return no("Para tomar urgencias, tu plan tiene que incluirlas y el 24/7 estar encendido.", "To take emergencies, your plan has to include them and 24/7 has to be on.");
      if (x.abierta && !x.vivo) return no("Esta urgencia ya no está disponible para tu negocio.", "This emergency is no longer available to your business.");
      const m = await valor("sol_em_min");
      return no(`Pasaron los ${m} minutos: la emergencia se cerró.`, `The ${m} minutes passed: the emergency closed.`);
    }
    // «La tomó otro» es solo para quien la tenía viva en esta salida: quien ya la perdió, no contestó o la dejó antes no recibe otro aviso.
    const otros = (await c.query<{ b: string }>(`update request_targets set status = 'lost' where request_id = $1::bigint and business_id <> $2 and status = 'sent' returning business_id as b`, [t.rid, negocio])).rows.map((x) => x.b);
    await c.query(`update request_targets set status = 'taken', answered_at = now(), answered_by = $3::uuid where request_id = $1::bigint and business_id = $2`, [t.rid, negocio, actorId]);
    const it = (await c.query<{ item: string; name: Bi; cents: number; eta: number; mem: string | null; tz: string; m: number }>(
      `select i.id::text as item, i.name, ${SALIDA_EM} as cents, coalesce(ts.emergency_eta_min, 60) as eta,
              (select id::text from business_members where business_id = $2 and user_id = $3 and status = 'active' limit 1) as mem, ci.timezone as tz,
              (extract(hour from now() at time zone ci.timezone) * 60 + extract(minute from now() at time zone ci.timezone))::int as m
         from request_targets t join items i on i.id = t.item_id join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id left join trade_settings ts on ts.business_id = b.id where t.id = $1::bigint`, [t.tid, negocio, actorId])).rows[0]!;
    const mem = it.mem ?? (await c.query<{ id: string }>(`select id::text from business_members where business_id = $1 and kind = 'owner' and status = 'active' limit 1`, [negocio])).rows[0]?.id ?? null;
    const cita = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
    let det: Record<string, unknown>;
    if (gana.rubro === "auto") {
      const f = gana.form as { ek: string; nota: string };
      const veh = gana.veh ? (await c.query<{ id: string; t: string; y: string; make: string; md: string; size: string; mi: number | null }>(
        `select id::text, year::text as y, make, model as md, size, mileage as mi from user_vehicles where id = $1::uuid and user_id = $2::uuid`, [gana.veh, gana.uid])).rows[0] ?? null : null;
      if (veh) veh.t = vehiculoTexto(veh.y, veh.make, veh.md);
      det = { rubro: "auto", svc: it.name, svcId: it.item, k: "grua", w: "dom", dom: true, sel: {}, opts: [], adds: [], sms: true, emer: { num: numero, ek: f.ek, eta: it.eta, salida: it.cents },
        ...(veh ? { veh: { id: veh.id, t: veh.t, size: veh.size, mi: veh.mi } } : {}), win: it.m + it.eta };
    } else {
      const f = gana.form as { ek: string; nota: string; acceso: string | null; casa: { dir: string; tenure: string } };
      det = { rubro: "hogar", svc: it.name, svcId: it.item, k: "emer", sel: {}, opts: [], adds: [], sms: true, emer: { num: numero, ek: f.ek, eta: it.eta, salida: it.cents },
        casa: { id: gana.home, dir: f.casa.dir, tenure: f.casa.tenure }, win: it.m + it.eta, area: null, acceso: f.acceso ? "llave" : "casa", accesoNota: f.acceso, landlord: f.casa.tenure === "inq" ? true : null };
    }
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, customer_note, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       values ($1, 'appointment', $2, $3, $4, $5, 'confirmed', 'road', now(), 120, 0, nullif($6, ''), $7::jsonb, $8, $8, 0, 'local', now(), now(), gen_random_uuid(), $9) returning id::text`,
      [cita, gana.city, negocio, gana.uid, mem, String(gana.form.nota ?? ""), JSON.stringify(det), it.cents, entorno !== "produccion"])).rows[0]!.id;
    await anotarEstados(c, op); // el tope del estado al aprobar mira los de este momento
    // Auto: el lugar del carro y el destino del remolque pasan de la solicitud a la cita en sus columnas (la misma transacción; nunca dentro de details).
    if (gana.rubro === "auto") await c.query(`update operations o set address_text = r.address_text, address_ref = r.address_ref, address_geom = r.address_geom, tow_dest = r.tow_dest from service_requests r where o.id = $1::bigint and r.id = $2::bigint`, [op, t.rid]);
    // 21 dic (mandato D, cambio 3) · La cita guarda el vehículo de la solicitud solo si es de la misma persona (comprobado en la misma consulta).
    if (gana.rubro === "auto" && gana.veh) await c.query(`update operations o set vehicle_id = v.id from user_vehicles v where o.id = $1::bigint and v.id = $2::uuid and v.user_id = $3::uuid`, [op, gana.veh, gana.uid]);
    const hora = (await c.query<{ h: string }>(`update operations o set arrive_by = now() + make_interval(mins => $2::int) from cities ci where o.id = $1::bigint and ci.id = o.city_id returning to_char(o.arrive_by at time zone ci.timezone, 'FMHH12:MI AM') as h`, [op, it.eta])).rows[0]!.h;
    // H-2 · Las respuestas de la urgencia siguen con la visita.
    await c.query(`update operations o set customer_answers = r.customer_answers from service_requests r where o.id = $1::bigint and r.id = $2::bigint`, [op, t.rid]);
    await c.query(`update service_requests set operation_id = $2::bigint where id = $1::bigint`, [t.rid, op]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'sent', 'user', $2, $3::jsonb), ($1::bigint, 'accepted', 'member', $4, $5::jsonb), ($1::bigint, 'on_the_way', 'member', $4, null)`,
      [op, gana.uid, JSON.stringify({ es: `Emergencia ${numero}`, en: `Emergency ${numero}` }), actorId, JSON.stringify({ es: "Tomó la emergencia", en: "Took the emergency" })]);
    const nb = (await c.query<{ n: string }>(`select name as n from businesses where id = $1`, [negocio])).rows[0]!.n;
    aviso = { uid: gana.uid, negocio: nb, eta: it.eta, otros, hora, cents: it.cents };
    return { ok: true, cita };
  }).catch(sinParte("negocio")); // Decisión DE
  if (r.ok && aviso) {
    const a = aviso as { uid: string; negocio: string; eta: number; otros: string[]; hora: string; cents: number }, av = await import("./avisos");
    await av.avisar(a.uid, "em_ok", { negocio: a.negocio, eta: String(a.eta), ...(a.cents > 0 ? { vence: a.hora, salida: money(a.cents) } : {}) }, { href: `/cita/${r.cita}`, ref: ["appointment", r.cita] });
    for (const b of a.otros) await av.avisarNegocio(b, "em_tomada", { num: numero }, { href: `/panel/${b}/hoy?det=sol:${numero}`, ref: ["request", numero] });
  }
  return r;
}

/* Quien la tomó no fue (lib/urgencia-otra.ts › cayoEm, con los candados puestos y su destino ya marcado): la misma solicitud vuelve a buscar desde SU lugar, sin él y con su plazo entero.
   Sale sola: nadie le pregunta el precio, así que solo va a quien hoy no pide más de lo que ella ya vio. Si solo quedan más caros, no se buscó a otro (em_busco) y «Mandarla otra vez» le enseña el precio.
   Con `sola` en false, con otra viva del mismo rubro o sin a quién mandarla, queda «nobody» en el momento. La copia de cómo entrar que llevaba la cita que se cayó se borra ya. */
export async function volverASalir(c: PoolClient, reqId: string, userId: string, opId: string, sola: boolean): Promise<"sent" | "nobody"> {
  await c.query(`update operations set details = details - 'accesoNota' where id = $1::bigint and kind = 'appointment' and details ? 'accesoNota'`, [opId]);
  const s = (await c.query<{ ek: string; rubro: string; casa: string | null; ciudad: string; lat: number | null; lng: number | null }>(
    `select coalesce(form->>'ek', '') as ek, rubro, home_id::text as casa, city_id as ciudad, st_y(address_geom::geometry) as lat, st_x(address_geom::geometry) as lng from service_requests where id = $1::bigint and mode = 'em'`, [reqId])).rows[0]!;
  const rubro = rubroEm(s.ek), punto = s.lat != null && s.lng != null ? { lat: Number(s.lat), lng: Number(s.lng), ciudad: s.ciudad } : null;
  const libre = sola && !!rubro && rubro === s.rubro && !(await otraBuscando(c, userId, rubro)) && !(await urgenciaConCita(c, userId, rubro));
  let busca = libre && (rubro === "hogar" || !!punto); // false: nadie más la vio, y la pantalla no dice que nadie puede ir (em_busco)
  // Una pedida antes de guardar lo que vio: el precio de la visita que se cayó.
  const de = { rid: reqId, casa: s.casa }, techo = busca ? await techoEm(c, reqId) ?? (await c.query<{ s: number }>(`select subtotal_cents as s from operations where id = $1::bigint`, [opId])).rows[0]!.s : null;
  const B = busca ? await ponerRonda(c, reqId, await candEm(c, userId, s.ek, punto, { ...de, techo })) : [], st = B.length ? "sent" : "nobody";
  if (busca && !B.length && (await candEm(c, userId, s.ek, punto, de)).length) busca = false;
  await c.query(`update service_requests set status = $2, accepted_business_id = null, accepted_at = null, operation_id = null, reopened_at = now(), em_round = em_round + 1, em_busco = $3 where id = $1::bigint`, [reqId, st, busca]);
  await plazoEm(c, reqId, st);
  return st;
}
/* Una urgencia que sale otra vez (la persona la manda, o quien la tomó no fue) tiene su plazo entero; si no queda nadie, se cierra ya. Va por reloj: solo sale a quien atiende 24/7. */
async function plazoEm(c: Q, id: string, st: "sent" | "nobody") {
  await c.query(`update service_requests set status = $2, updated_at = now(), em_busco = em_busco or $2 = 'sent', respond_by = case when $2 = 'sent' then now() + make_interval(mins => ${cfgSql("sol_em_min")}) else least(respond_by, now()) end where id = $1::bigint`, [id, st]);
}
const otraBuscando = async (c: Q, userId: string, rubro: string) => !!(await c.query(`select 1 from service_requests z where z.user_id = $1 and z.mode = 'em' and z.rubro = $2 and z.status = 'sent' and z.respond_by > now()`, [userId, rubro])).rowCount;
/* Las millas del aviso de una solicitud: desde la zona de su lugar o de su casa. */
export async function millasDeSolicitud(reqId: string, ids: string[]): Promise<Record<string, string>> {
  const s = (await db().query<{ uid: string; casa: string | null; lat: number | null; lng: number | null }>(`select user_id::text as uid, home_id::text as casa, st_y(address_geom::geometry) as lat, st_x(address_geom::geometry) as lng from service_requests where id = $1::bigint`, [reqId])).rows[0];
  return millasZona(db(), ids, !s ? null : s.lat != null && s.lng != null ? { lat: Number(s.lat), lng: Number(s.lng) } : { casa: s.uid, id: s.casa });
}

/* Nadie aceptó a tiempo: «nadie disponible» (no se cobró nada). */
export async function vencerEmergencias(f: { userId?: string } = {}) {
  // La solicitud y sus avisos se cierran en la misma sentencia: con dos, apagaría los de una salida que acaba de empezar.
  const L = (await db().query<{ id: string; number: string; uid: string }>(
    `with s as (update service_requests set status = 'nobody', updated_at = now() where mode = 'em' and status = 'sent' and respond_by < now() ${f.userId ? "and user_id = $1" : ""}
                returning id, number, user_id),
          t as (update request_targets q set status = 'expired' from s where q.request_id = s.id and q.status = 'sent' returning q.id)
     select s.id::text, s.number, s.user_id::text as uid from s`, f.userId ? [f.userId] : [])).rows;
  for (const x of L) {
    await (await import("./avisos")).avisar(x.uid, "em_nadie", { num: x.number, min: String(await valor("sol_em_min")) }, { href: `/pre/${x.number}`, ref: ["request", x.number] });
  }
}

/* El panel: las emergencias abiertas que este negocio puede tomar (arriba en Hoy) y el detalle. Antes de aceptar: la zona aproximada y las millas
   (ZONA_PUNTO), nunca la dirección, el punto, la referencia, el acceso ni el destino. Después, solo para el que la tomó y mientras su cita siga
   confirmada, todo (Auto por lugarCita). Quien ya no puede tomarla ni la tiene (la tomó otro, venció, la dejó, se canceló) conserva solo el historial:
   lo de la persona no sale de la consulta (DESTINO_VIVO, la regla de todas las solicitudes). La lista de Hoy solo llega a negocios activos, Pro y con 24/7 (la condición del despacho).
   La vista de solo lectura del equipo nunca recibe el lugar exacto, la referencia, la nota, el acceso ni el destino. */
export type EmFila = { numero: string; rubro: RubroEm; que: Bi; ek: string; casa: string; zona: { lat: number; lng: number } | null; lugar: LugarVista | null; millas: number | null; min: number;
  nota: string; acceso: string | null; dest: string | null; veh: string | null; fotos: string[]; salida: number; vio: boolean; st: string; cita: string | null; quien: string;
  // salida: el precio con el que nace (o nació) la visita. vio: hoy cobra más, y vale el que vio la persona al pedir
  cx: boolean; // la había tomado y la persona la canceló
  dejo: "cancelled" | "late" | "not_there" | "address" | null; // este negocio la tomó y no fue: por qué (no le vuelve a salir)
  resp: Respuesta[] | null; // H-2 · respuestas a las preguntas de la urgencia: mientras este negocio pueda tomarla o la tenga; nunca en la vista del equipo
  vivo: boolean; fecha: Bi }; // S-103 · puede tomarla o la tiene (DESTINO_VIVO). Si no: número, tipo, cuándo se le mandó y su estado; nada de la persona
/* La zona aproximada (~500 m, el redondeo de ZONA_PUNTO) del punto de la urgencia, escrita fija para que la consulta se pueda comprobar de antemano. */
const ZONA_PG = `case when p.g is null then null else round(st_y(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as zona_lat,
   case when p.g is null then null else round(st_x(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as zona_lng`;
/* Las millas que ve el negocio antes de confirmar se miden desde esa misma zona (su centro), no desde el punto exacto. */
const ZONA_PG_GEO = `st_setsrid(st_makepoint(round(st_x(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}, round(st_y(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}), 4326)::geography`;
export async function emergenciasPanel(negocio: string, numero?: string): Promise<EmFila[]> {
  await vencerEmergencias();
  const ro = soloLectura();
  const L = (await db().query<Omit<EmFila, "zona" | "lugar" | "fecha"> & { id: string; zona_lat: number | null; zona_lng: number | null; mandada: Date; tz: string }>(
    `select /* pantalla */ r.id::text, r.number as numero, r.rubro, r.form->'svc' as que, r.form->>'ek' as ek,
            case when x.ok and r.rubro = 'hogar' then coalesce(r.form#>>'{casa,dir}', '') else '' end as casa, greatest(0, ceil(extract(epoch from r.respond_by - now()) / 60))::int as min,
            case when $3::boolean or not v.vivo then '' else coalesce(r.form->>'nota', '') end as nota, case when x.ok then r.form->>'acceso' end as acceso, case when x.ok then r.tow_dest end as dest,
            case when v.vivo then r.form#>>'{veh,t}' end as veh, t.status as st, v.vivo, t.notified_at as mandada, ci.timezone as tz, t.fell_why as dejo, (select number from operations where id = r.operation_id and business_id = $1) as cita,
            exists (select 1 from operations oc where oc.id = r.operation_id and oc.business_id = $1 and oc.status = 'cancelled' and oc.cancelled_by = 'user') as cx,
            case when not $3::boolean and v.vivo then r.customer_answers end as resp,
            case when v.vivo then coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') else '' end as quien, coalesce(entero_o_nulo((select o.details#>>'{emer,salida}' from operations o where o.id = r.operation_id and o.business_id = $1))::int, ${SALIDA_EM}) as salida, coalesce(t.precio_visto_cents < i.price_cents, false) as vio,
            case when p.g is not null and b.geo is not null then round((ST_Distance(case when x.ok then p.g else ${ZONA_PG_GEO} end, b.geo) / 1609.344)::numeric, 1)::float end as millas, ${ZONA_PG},
            case when v.vivo then array(select m.url from media m where m.owner_kind = 'request' and m.owner_id = r.id::text and m.status = 'visible' order by m.sort) else '{}'::text[] end as fotos
       from request_targets t join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id left join items i on i.id = t.item_id
       cross join lateral (select ${DESTINO_VIVO} as vivo) v
       cross join lateral (select not $3::boolean and r.accepted_business_id = $1 and t.status = 'taken'
                             and exists (select 1 from operations o where o.id = r.operation_id and o.business_id = $1 and o.status = 'confirmed') as ok) x
       left join lateral (select coalesce(r.address_geom, (select a.geo from user_homes h join user_addresses a on a.id = h.address_id where h.id = r.home_id)) as g) p on v.vivo
      where t.business_id = $1 and r.mode = 'em' and ${numero ? "r.number = $2" : `t.status = 'sent' and r.status = 'sent' and $2::text is null and b.status = 'active'
          and exists (select 1 from trade_settings ts left join business_stats_cache st on st.business_id = ts.business_id where ts.business_id = b.id and ts.h24 and coalesce(st.plan, 'free') = 'pro')`} order by r.respond_by limit 10`, [negocio, numero ?? null, ro])).rows;
  const out: EmFila[] = [];
  for (const { id, zona_lat, zona_lng, mandada, tz, ...x } of L) {
    const zona = zona_lat != null && zona_lng != null ? { lat: Number(zona_lat), lng: Number(zona_lng) } : null;
    // El detalle (una sola fila) de una urgencia de Auto: el lugar sale de lugarCita (exacto solo para el que la tomó y fuera de la vista del equipo).
    const lugar = x.rubro !== "auto" || !x.vivo ? null : numero ? await lugarCita(db(), { negocio, solicitudId: id }) : zona ? { exacto: false as const, zona, millas: x.millas, destZona: null, ruta: null } : null;
    out.push({ ...x, casa: lugar?.exacto ? lugar.texto : x.casa, zona, lugar, fecha: fechaBi(mandada, tz, true)! });
  }
  return out;
}
