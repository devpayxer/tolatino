import "server-only";
import { fotosListas, pagoDicho } from "./deposito-comun";
import { alguienRecibe } from "./recibe-citas";
import { cerrarLlave, llaveCambiada, llaveHecha } from "./llave-servidor"; // Seguridad · S-65
import { cadaSilla } from "./modelo-precios";
import { MARCA_LIBRE, POR_ASIGNAR } from "./cita-por-asignar";
import { VE_LA_CASA } from "./lugar-pedido";
import { FOTO_ITEM, FOTO_PERSONA, LOGO_NEG } from "./foto-se-ve";
import { diasEspeciales } from "./dias-especiales";
import { CONTROL_OK, ESTA_EN_LA_CITA, SERVICIO_BELLEZA, SUBS_A_LA_VISTA } from "./visible-publico";
import type { DatosNino } from "./ninos-privado";
import { valores } from "./config";
import { askServicio, edadMinima, respuestasDe } from "./catalogo-sub";
import { ESTADO_NEGOCIO, textoParteFuera, type LoAceptado } from "./partes-vivas";
import { estadoEstimado, type EstadoEstimado } from "./estimados";
import type { PoolClient } from "pg";
import { db } from "./db";
import { AHORA_PIDE } from "./cuenta-activa";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { valor } from "./config";
import { domicilioDe, guardarLugar, lugarDomicilio, lugarMio, type EntradaLugar, type Lugar } from "./lugar-auto";
import { cambioTarde, noCambia, type NoCambia } from "./cambio-cita";
import { ESPERA_EST_SQL } from "./estimado-silencio";
import { esMotivoEntrar, MOTIVOS_ENTRAR } from "./no-pude-entrar-texto";
import type { Limite } from "./plazo-txt";
import { EN, LIMITE_SQL, noCabeMover, PLAZO_CAMBIO, PLAZO_CITA, plazoDeSolicitud, type PlazoCita } from "./plazo-negocio";
import { topeSolicitudes } from "./citas-tope";
import { alCancelar, horaDom, CIERRE_SQL, FALTO_SQL, moverHora, noLlegoVista, PEDIR_AYUDA_SQL, PREGUNTA_SQL, preguntaVista, REVISA_EQUIPO, type FilaPregunta, pedirAyuda, propuestaAbierta, SALIDA_SQL, type Falto, svcDom, vaAlCliente, YA_HAY_PROPUESTA, type Cierre, type PedirAyuda, type Salida } from "./citas-salidas";
import { frenoPorReclamo } from "./ayuda-etapa";
import { OPERACION_DELICADA, SIN_SERVICIO } from "./operacion-delicada";
import type { Pregunta } from "./silencio-texto";
import { pasarela } from "./pagos/pasarela";
import { bancoPide } from "./pagos/verificacion";
import { cobrarOperacion, comision, devolucionesDe, registrarRetencion, soltarSuelta, type Retenida } from "./cobros";
import { usd } from "./dinero-comun";
import { cantidadMedidaDe } from "./oficios-texto";
import { precioCambio, subioLoVisto, type Visto } from "./total-servicio";
import { precioDe, precioVivo, seDescuenta } from "./oficios-texto";
import { enteroONulo } from "./llave-sql";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* Citas (Fase 3 · 3b). Lo que el cliente ve en la ficha (pestaña Servicios, hoja del servicio) y el Booking: el motor de
   disponibilidad y el envío. Fuente: prototipo neg-bell-book.js (priceOf, slotsFor, bookVals, submit) con los conflictos
   resueltos en docs/diseno/plan/fase3-citas.md.
   - Disponibilidad real: el horario de la persona (o el del negocio, menos los días cerrados) menos sus citas vivas
     (pendientes, con cambio propuesto o confirmadas), cada una con su tiempo entre citas. Pasos de 30 min (60 si el
     servicio dura 3 h o más), el servicio cabe antes de cerrar y hoy solo desde ahora + 30 min. 14 días.
   - El servidor decide todo: precio por persona, opciones, extras, duración, depósito y si la hora sigue libre (con un
     candado por negocio al enviar: dos personas no toman la misma hora).
   - Depósito: se retiene en la tarjeta al enviar; se cobra al confirmar (al instante si confirma al instante) y se libera
     si no se confirma. Lo pone el negocio o cada silla. Las sillas rentadas cobran con su propia cuenta (bloque 3d); hasta
     entonces una silla rentada no pide depósito.
   - Comisión de To'Latino: 8 % de lo que pasa por la tarjeta (fee_rules 'cita'); el depósito liberado no paga nada. */
type Bi = { es: string; en: string };
export type Q = PoolClient | ReturnType<typeof db>;
export const hm2m = (hm: string) => { const [h = 0, m = 0] = hm.split(":").map(Number); return h * 60 + m; };
export const horaL = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const fecha = (hoy: string, i: number) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); };
const dowDe = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID = /^\d{1,18}$/;
export const DIAS = 14;
/* TIE-1b · Las categorías que reciben citas en su local con este motor: Belleza y las tiendas que atienden con hora (sastrería, estética canina, vestidos y trajes). */
const CITA_LOCAL = ["NEG-BELL", "NEG-TIENDA"];

export type Politica = { auto: boolean; resp: number; dep: number; cxh: number; tol: number; pick: boolean; exp: number; corte: number };
const POL: Politica = { auto: false, resp: 30, dep: 0, cxh: 2, tol: 15, pick: true, exp: 2, corte: 0 };

export type OpcionPub = { t: Bi; o: { n: Bi; p: number; m: number }[] };
export type ServicioPub = {
  id: string; sec: string | null; name: Bi; desc: Bi; cents: number; dur: number; desde: boolean; opts: OpcionPub[]; extra: boolean; gratis: boolean; foto: string | null;
  cat?: boolean; // S-1 · del catálogo: sin precio no se reserva (tampoco si sus opciones lo dejan en $0)
  hacen: { id: string; cents: number }[]; // quién lo hace y a qué precio (con sillas rentadas, el de cada silla)
};
export type PersonaPub = {
  id: string; nombre: string; corto: string; kind: "owner" | "staff" | "renter"; silla: number | null; foto: string | null;
  auto: boolean; resp: number; dep: number; // reglas efectivas: las de su silla (sillas rentadas) o las del negocio
};
export type MiaCita = { numero: string; st: "pend" | "ok" | "alt"; svc: { es: string; en: string }; ymd: string; i: number; m: number; con: string; resp: number };
export type CitasPublica = {
  negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; telefono: string | null; foto: string | null };
  model: "emp" | "comm" | "chair"; secciones: { id: string; name: Bi }[]; servicios: ServicioPub[]; extras: ServicioPub[]; gente: PersonaPub[];
  w: { uno: Bi; varios: Bi; silla: Bi }; // barbero/silla o estilista/estación (prototipo CH)
  pol: Politica; can: boolean; off: "pausa" | "tope" | "apagado" | "nadie" | "radio" | null; mia: MiaCita | null; hoy: string;
  dom: "solo" | "elige" | null; // BEL-4 · va a domicilio: siempre, o la clienta elige; null = en el local (también si tiene local y le falta el radio)
  abierto: boolean; // 23 dic · ahora cuenta el plazo (local abierto y no es de noche): solo entonces se dice en cuánto suele contestar
};

export type Ctx = {
  id: string; cat: string; name: string; tz: string; city: string; plan: string; address: string | null; alConfirmar: boolean; phone: string | null; foto: string | null; mods: string[];
  off: Record<string, { reason?: string }>; hoy: string; now: number; model: CitasPublica["model"]; mes: string;
  horas: Record<number, [number, number][]>; especiales: { desde: string; hasta: string; closed: boolean; ranges: [number, number][] }[]; temporadas: { desde: string; hasta: string }[];
  cerradoHasta: string | null; cerradoHoy: boolean; pol: Politica; cuenta: string | null; barberia: boolean; tienda: boolean;
};
export type Persona = PersonaPub & { recibe: boolean; mismo: boolean; wk: ([number, number] | null)[] | null; cuenta: string | null; // cuenta: a dónde va el depósito
  lic: number | null }; // S-58 · Doctores y Profesionales: cuántos días seguidos desde hoy puede atender por su licencia (0 = ninguno; -1 = ninguno y nunca tuvo una verificada); null = no aplica

export async function contexto(c: Q, negocio: string, cats: string[] = ["NEG-BELL", "NEG-AUTO", "NEG-HOGAR", "NEG-TIENDA"], o: LoAceptado = {}, dias = DIAS): Promise<Ctx | null> {
  const b = (await c.query<{
    id: string; cat: string; name: string; tz: string; city: string; plan: string; address: string | null; alConfirmar: boolean; phone: string | null; foto: string | null; mods: string[]; off: Record<string, { reason?: string }> | null;
    hoy: string; hm: string; mes: string; model: CitasPublica["model"] | null; cerrado_hasta: string | null; cerrado_hoy: boolean; pol: Record<string, unknown> | null; acct: string | null; subs: string[];
  }>(
    `select b.id, b.category_id as cat, b.name, ci.timezone as tz, b.city_id as city, coalesce(st.plan, 'free') as plan, case when b.works_from_home then null else b.address end as address, (b.works_from_home and b.address is not null) as "alConfirmar", b.phone, ${LOGO_NEG("b")} as foto, b.modules_on as mods, b.modules_off as off,
            (now() at time zone ci.timezone)::date::text as hoy, to_char(now() at time zone ci.timezone, 'HH24:MI') as hm, to_char(now() at time zone ci.timezone, 'YYYY-MM') as mes,
            b.svc_model as model, ${SUBS_A_LA_VISTA("b")} as subs, (b.temp_closed_until at time zone ci.timezone)::date::text as cerrado_hasta, coalesce(b.closed_on = (now() at time zone ci.timezone)::date, false) as cerrado_hoy,
            to_jsonb(p) as pol, (select k.cuenta from negocio_cuenta_cobro(b.id) k where k.cobra) as acct
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id left join booking_policies p on p.business_id = b.id
      where b.id = $1 and ${ESTADO_NEGOCIO("$3")} and b.category_id = any($2::text[])`, [negocio, cats, !!o.loAceptado])).rows[0]; // el Booking de Belleza pide solo Belleza (Auto y Hogar tienen el suyo, Fase 4)
  if (!b) return null;
  // Una tras otra: `c` puede ser el cliente de la transacción de enviarCita.
  const h = await c.query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [negocio]);
  // 9n-10 · Días especiales Y la temporada («Abro por temporada»: fuera de ella no se ofrece ningún día), de lib/dias-especiales.ts.
  const e = await diasEspeciales(c, negocio, b.hoy, dias);
  const rng = (L: [string, string][]) => L.map(([a, z]) => { const A = hm2m(a), Z = hm2m(z); return [A, Z <= A ? Math.min(Z + 1440, 1440) : Z] as [number, number]; });
  const horas: Ctx["horas"] = {};
  for (const d of h.rows) horas[d.weekday] = d.open ? rng(d.ranges) : [];
  const p = b.pol as Record<string, never> | null;
  const pol: Politica = p ? { auto: !!p.auto_approve, resp: p.response_min ?? 30, dep: p.deposit_cents ?? 0, cxh: p.cancel_free_h ?? 2, tol: p.tolerance_min ?? 15, pick: p.staff_pick ?? true, exp: p.expires_h ?? 2, corte: p.close_cut_min ?? 0 } : POL;
  // Cuenta de cobro para depósitos: una simulada solo en el sandbox (aunque haya clave: 9 dic, modo por cuenta); una real, solo con la clave de Stripe.
  const cuenta = pasarela.cuentaUsable(b.acct);
  return {
    id: b.id, cat: b.cat, name: b.name, tz: b.tz, city: b.city, plan: b.plan, address: b.address, alConfirmar: b.alConfirmar, phone: b.phone, foto: b.foto, mods: b.mods ?? [], off: b.off ?? {}, hoy: b.hoy, now: hm2m(b.hm), mes: b.mes,
    model: b.model ?? "emp", horas, especiales: e.esp.map((x) => ({ desde: x.desde, hasta: x.hasta, closed: x.closed, ranges: rng(x.ranges ?? []) })), temporadas: e.temporadas,
    cerradoHasta: b.cerrado_hasta, cerradoHoy: b.cerrado_hoy, pol, cuenta, barberia: (b.subs ?? []).includes("NEG-BELL-01"), tienda: b.cat === "NEG-TIENDA",
  };
}

/* S-58 · En Doctores y Profesionales cada persona trae hasta qué día puede atender (dias_que_atiende, 1302): `rangos` no le da horas después, así que lo respeta todo lo que sale de aquí
   (reservar, proponer, «otra hora», cambiar, pasar la cita, la etiqueta de la tarjeta). `svc`: el servicio, para pedir también el permiso que ese trámite exige. Guardián licenciaValeUnaSola. */
export const CON_LICENCIA = ["NEG-SALUD", "NEG-PRO"];
export async function gente(c: Q, x: Ctx, svc: string | null = null): Promise<Persona[]> {
  const lic = CON_LICENCIA.includes(x.cat) ? new Map((await c.query<{ id: string; n: number }>(`select member_id::text as id, dias as n from dias_que_atiende($1, $2::bigint, $3)`, [x.id, svc, DIAS + 1])).rows.map((r) => [r.id, r.n])) : null;
  const r = await c.query<{ id: string; nombre: string; kind: Persona["kind"]; silla: number | null; foto: string | null; auto: boolean; resp: number | null; dep: number | null; recibe: boolean; mismo: boolean; wk: Persona["wk"]; macct: string | null }>(
    `select m.id::text, m.display_name as nombre, m.kind, m.chair_seat as silla, m.photo_url as foto, m.chair_auto as auto, m.chair_response_min as resp, m.chair_deposit_cents as dep,
            m.takes_bookings as recibe, m.same_as_business_hours as mismo, m.weekly_schedule as wk, silla_cuenta_cobro(m.id) as macct
       from business_members m
      where m.business_id = $1 and m.status = 'active' and m.show_on_page and m.hidden_by_admin is null
      order by (m.kind = 'owner') desc, m.chair_seat nulls last, m.sort, m.id`, [x.id]);
  const silla = x.model === "chair";
  // Una cuenta simulada solo cobra en el sandbox (aunque haya clave: 9 dic, modo por cuenta); una real, solo con la clave de Stripe.
  const valida = (a: string | null) => pasarela.cuentaUsable(a);
  return r.rows.map((m) => {
    const dep = silla ? (m.dep ?? x.pol.dep) : x.pol.dep;
    // Silla rentada: el depósito va a SU cuenta de cobro (3d); sin cuenta conectada no pide depósito en línea.
    const cuenta = silla && m.kind === "renter" ? valida(m.macct) : x.cuenta;
    return {
      id: m.id, nombre: m.nombre, corto: m.nombre.split(" ")[0] ?? m.nombre, kind: m.kind, silla: silla ? m.silla : null, foto: m.foto,
      auto: silla ? m.auto : x.pol.auto, resp: silla ? (m.resp ?? x.pol.resp) : x.pol.resp,
      dep: cuenta ? dep : 0,
      recibe: m.recibe, mismo: m.mismo, wk: m.wk, cuenta, lic: lic?.size ? lic.get(m.id) ?? -1 : null,
    };
  });
}

/* C-0a · `op`: la cita propia que se está cambiando de hora. Lo que ya se reservó en ella se sigue pudiendo mover aunque después se le haya puesto un control (ESTA_EN_LA_CITA). */
async function servicios(c: Q, x: Ctx, G: Persona[], op: string | null = null) {
  const S = await c.query<{ id: string; name: Bi }>(`select id::text, name from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [x.id]);
  const I = await c.query<Omit<ServicioPub, "hacen">>(
      `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, coalesce(i.duration_min, 30) as dur,
              i.price_from as desde, i.svc_opts as opts, i.is_extra as extra, i.is_free as gratis, ${FOTO_ITEM("i")} as foto, (i.subcategory_id is not null or i.template_id is not null) as cat
         from items i where i.business_id = $1 and (${SERVICIO_BELLEZA("i")} or ${ESTA_EN_LA_CITA("i", "$2")}) order by i.is_extra, i.sort, i.id`, [x.id, op]);
  const H = await c.query<{ item: string; member: string; cents: number | null }>(
      `select s.item_id::text as item, s.member_id::text as member, s.price_cents as cents from staff_services s join items i on i.id = s.item_id where i.business_id = $1 and ($2::bigint is null or ${MARCA_LIBRE})`, [x.id, op]); // al cambiar una cita que ya existe, solo cuentan las marcas de quien sigue en el equipo
  const ok = G.filter((p) => p.recibe);
  // Sin nadie que reciba citas la lista se sigue viendo, con el precio del local y sin persona (no se reserva: la ficha ofrece llamar).
  const sinNadie = ok.length ? null : [{ id: "", cents: 0 }];
  const L: ServicioPub[] = I.rows.map((s) => {
    // S-1 · En lo del catálogo, una persona con su precio en $0 no lo hace: sin precio no se reserva (la misma regla que el servicio).
    const rows = H.rows.filter((h) => h.item === s.id).map((h) => ({ ...h, cents: cadaSilla(x.model) ? h.cents : null })), precio = (h: { cents: number }) => !s.cat || h.cents > 0 || (h.cents === 0 && s.gratis);
    // Sin nadie marcado: lo hace cualquiera que recibe citas, al precio del local.
    const hacen = rows.length ? rows.filter((h) => ok.some((p) => p.id === h.member)).map((h) => ({ id: h.member, cents: h.cents ?? s.cents })).filter(precio) : ok.map((p) => ({ id: p.id, cents: s.cents }));
    return { ...s, opts: Array.isArray(s.opts) ? s.opts : [], hacen: sinNadie ? sinNadie.map((z) => ({ ...z, cents: s.cents })) : hacen };
  });
  return { secciones: S.rows, servicios: L.filter((s) => !s.extra && s.hacen.length), extras: L.filter((s) => s.extra) };
}

/* ¿Se puede pedir hora en línea? Módulo de citas encendido, sin pausa de To'Latino y, con Free, solicitudes del mes. */
async function puede(c: Q, x: Ctx): Promise<Exclude<CitasPublica["off"], "nadie">> {
  if (!x.mods.includes("citas")) return "apagado";
  if (x.off.citas || x.off.svc) return "pausa";
  if (x.plan === "pro") return null;
  const r = (await c.query<{ cap: number; usados: number }>(
    `select cfg_int('free_ops_cap') as cap,
            (select count(*)::int from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2) as usados`, [x.id, x.mes])).rows[0];
  return r && r.usados >= r.cap ? "tope" : null;
}

/* `op`: la cita propia que se cambia de hora (su pantalla); en la ficha y al reservar, nula. */
export async function citasPublica(negocio: string, userId: string | null, op: string | null = null): Promise<CitasPublica | null> {
  const pool = db(), x = await contexto(pool, negocio, CITA_LOCAL); // el pool (sin transacción): se puede en paralelo
  if (!x || !(x.mods.includes("svc") || x.mods.includes("citas"))) return null;
  const G = await gente(pool, x);
  const hay = await alguienRecibe(pool, negocio);
  const [{ secciones, servicios: S, extras }, cerrado, mia, D] = await Promise.all([servicios(pool, x, G, op), puede(pool, x), userId ? miaCita(pool, x, userId) : Promise.resolve(null), domicilioDe(pool, x.id)]);
  const off: CitasPublica["off"] = cerrado ?? (!hay ? "nadie" : D?.modo === "casa" && !D.listo ? "radio" : null); // BEL-4 · solo a domicilio y sin su radio: no se reserva en línea, se le escribe
  const ab = await pool.query<{ a: boolean }>(`select coalesce(abre <= now(), false) as a from plazo_negocio($1, now(), 1, null, null, true)`, [x.id]);
  if (!S.length) return null;
  const usados = new Set(S.flatMap((s) => s.hacen.map((h) => h.id)));
  return {
    negocio: { id: x.id, nombre: x.name, direccion: x.address, alConfirmar: x.alConfirmar, telefono: x.phone, foto: x.foto }, model: x.model, secciones: secciones.filter((s) => S.some((v) => v.sec === s.id)),
    servicios: S, extras, gente: G.filter((p) => p.recibe && usados.has(p.id)).map(({ recibe: _r, mismo: _m, wk: _w, cuenta: _c, lic: _l, ...p }) => p),
    pol: x.pol, can: off === null, off, dom: !D?.listo ? null : D.modo === "casa" ? "solo" : "elige", mia, hoy: x.hoy, abierto: ab.rows[0]?.a ?? false,
    w: x.tienda ? { uno: { es: "persona", en: "person" }, varios: { es: "personas", en: "people" }, silla: { es: "Puesto", en: "Station" } }
      : x.barberia ? { uno: { es: "barbero", en: "barber" }, varios: { es: "barberos", en: "barbers" }, silla: { es: "Silla", en: "Chair" } }
      : { uno: { es: "estilista", en: "stylist" }, varios: { es: "estilistas", en: "stylists" }, silla: { es: "Estación", en: "Station" } },
  };
}

async function miaCita(c: Q, x: Ctx, userId: string): Promise<MiaCita | null> {
  const r = (await c.query<{ numero: string; status: string; svc: string; svc_en: string; ymd: string; hm: string; con: string | null; resp: number | null }>(
    `select o.number as numero, o.status, coalesce(o.details #>> '{svc,es}', '') as svc, coalesce(nullif(o.details #>> '{svc,en}', ''), o.details #>> '{svc,es}', '') as svc_en, (o.scheduled_at at time zone $3)::date::text as ymd, to_char(o.scheduled_at at time zone $3, 'HH24:MI') as hm,
            m.display_name as con, m.chair_response_min as resp
       from operations o left join business_members m on m.id = o.member_id
      where o.user_id = $1 and o.business_id = $2 and o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed') and (o.status = 'change_proposed' or o.scheduled_at > now() - interval '1 hour')
      order by o.sent_at desc limit 1`, [userId, x.id, x.tz])).rows[0];
  if (!r) return null;
  return { numero: r.numero, st: r.status === "confirmed" ? "ok" : r.status === "change_proposed" ? "alt" : "pend", svc: { es: r.svc, en: r.svc_en }, ymd: r.ymd, i: Math.round((Date.parse(r.ymd) - Date.parse(x.hoy)) / 864e5), m: hm2m(r.hm),
    con: r.con?.split(" ")[0] ?? x.name, resp: x.model === "chair" ? (r.resp ?? x.pol.resp) : x.pol.resp };
}

/* ── Precio y tiempo de lo elegido con una persona (el mismo cálculo al mostrar y al enviar) ── */
export type Eleccion = { svc: string; opts: Record<string, number>; adds: string[] };
export function calcular(s: ServicioPub, extras: ServicioPub[], e: Eleccion, persona: string | null, soloHora = false) {
  const base = persona ? s.hacen.find((h) => h.id === persona)?.cents : Math.min(...s.hacen.map((h) => h.cents));
  if (base == null) return null;
  let cents = base, dur = s.dur;
  const ol: { g: Bi; o: Bi; p: number }[] = [];
  for (const [gi, g] of s.opts.entries()) {
    const k = e.opts[String(gi)];
    const o = k == null ? undefined : g.o[k];
    if (!o) return null; // cada grupo es obligatorio: «Elige 1»
    cents += o.p; dur += o.m; ol.push({ g: g.t, o: o.n, p: o.p });
  }
  if (!soloHora) { // S-1b · cambiar la hora de una cita ya hecha no recalcula ni guarda su total: solo usa la duración
  if (cents < 0) return null; // S-1b · el servicio con sus opciones nunca baja de $0: sin precio válido no hay total (tampoco se recorta)
  if (!cents && (base > 0 || (s.cat && !s.gratis))) return null; // S-1, CZ · ni en $0: a $0 solo lo que el negocio marcó «Gratis» o su servicio propio que ya era $0
  }
  const al: { id: string; name: Bi; cents: number; dur: number }[] = [];
  for (const id of [...new Set(e.adds)]) {
    const a = extras.find((z) => z.id === id);
    if (!a) return null;
    const ac = persona ? a.hacen.find((h) => h.id === persona)?.cents ?? a.cents : a.cents;
    cents += ac; dur += a.dur; al.push({ id: a.id, name: a.name, cents: ac, dur: a.dur });
  }
  return { cents, dur: Math.max(5, Math.min(600, dur)), base, ol, al };
}

/* ── Disponibilidad ── */
type Ocupa = { m: string; ymd: string; s: number; e: number; pueden?: string[] }; // m "" = por asignar; `pueden`: quién hace ese servicio
/* `guarda` (E-4): cuando se busca hora con «Cualquiera», también las que están por asignar: cada una guarda un lugar en su hora (huecos), para no vender dos veces a quien la tomará. */
/* dias: hasta dónde se mira. Quien ofrece más allá de la agenda normal lo dice (HGR-59: la visita de un plan se mueve hasta 60 días). */
export async function ocupadas(c: Q, x: Ctx, sinOp?: string | null, guarda = false, dias = DIAS): Promise<Ocupa[]> {
  // Lo que ocupa la agenda: pendientes y confirmadas en su hora; con «otra hora» del negocio, la hora propuesta (la pedida
  // quedó libre); con un cambio pedido por el cliente, su hora actual y la que pide.
  const r = await c.query<{ m: string; ymd: string; hm: string; d: number; b: number; pueden: string[] | null }>(
    `select coalesce(t.mem, o.member_id::text, '') as m, case when o.member_id is null and t.mem is null then (select array_agg(s.member_id::text) from staff_services s where ${MARCA_LIBRE} and s.item_id = case when o.details->>'svcId' ~ '^[0-9]{1,18}$' then (o.details->>'svcId')::bigint end) end as pueden, (t.at at time zone $2)::date::text as ymd, to_char(t.at at time zone $2, 'HH24:MI') as hm, coalesce(o.duration_min, 30) as d, o.buffer_min as b
       from operations o
       cross join lateral (
         select o.scheduled_at as at, null::text as mem where o.status in ('pending', 'confirmed')
         union all -- la hora pedida ocupa a la persona pedida (BEL-3), no a la de ahora
         select ((p.proposed->>'ymd')::date + make_interval(mins => (p.proposed->>'m')::int)) at time zone $2, p.proposed->>'member' from change_proposals p
          where p.operation_id = o.id and p.status = 'open' and p.proposed ? 'm' and (p.respond_by is null or p.respond_by > now()) -- vencida, la hora queda libre ya, sin esperar al barrido
       ) t
      where o.business_id = $1 and o.kind = 'appointment' and (o.member_id is not null or ($5::boolean and ${POR_ASIGNAR})) and o.status in ('pending', 'change_proposed', 'confirmed')
        and coalesce(o.status_detail, '') not in ('done', 'noshow')
        and t.at >= ($3::date at time zone $2) and t.at < (($3::date + $6::int) at time zone $2) and ($4::bigint is null or o.id <> $4::bigint)`,
    [x.id, x.tz, x.hoy, sinOp ?? null, guarda, dias + 1]);
  return r.rows.map((o) => { const s = hm2m(o.hm); return { m: o.m, ymd: o.ymd, s, e: s + o.d + o.b, ...(o.pueden ? { pueden: o.pueden } : {}) }; });
}
/* Si esa persona trabaja a esa hora: el tramo entero cabe en su horario de ese día (el suyo o el del negocio, con días cerrados y temporadas). */
/* 24 dic (CIT-3, regla 10) · ¿Esa hora ya no cabe en el horario de quien atiende? Para volver a mirarlo al ACEPTAR una hora que se pidió o se propuso antes: el negocio pudo cerrar ese día entre
   medias. Una urgencia va fuera de horario a propósito, y lo que el negocio dijo que atiende igual (details.igual) sigue en pie. */
export async function cierraA(c: Q, o: { biz: string; mid: string | null; dur: number; det: Record<string, unknown> }, ymd: string, m: number): Promise<boolean> {
  const ig = o.det?.igual as { ymd?: string; m?: number } | undefined;
  if (o.det?.emer || (ig?.ymd === ymd && ig.m === m)) return false;
  const x = await contexto(c, o.biz, CATS_CITA, { loAceptado: true }, 400);
  if (!x) return false;
  const p = o.mid ? (await c.query<Turno>(`select same_as_business_hours as mismo, weekly_schedule as wk from business_members where id = $1::uuid and status = 'active'`, [o.mid])).rows[0] : null;
  return !trabaja(x, p ?? { mismo: true, wk: null }, Math.round((Date.parse(ymd) - Date.parse(x.hoy)) / 864e5), m, o.dur);
}
export const CATS_CITA = ["NEG-BELL", "NEG-AUTO", "NEG-HOGAR", "NEG-SALUD", "NEG-PRO"];
export const YA_CIERRA: Record<"cliente" | "negocio", Bi> = {
  cliente: { es: "El negocio ya no abre a esa hora. Toca «No, gracias» y elige otra.", en: "The business is no longer open at that time. Tap “No, thanks” and choose another." },
  negocio: { es: "Ese día ya no abres a esa hora. Propón otra hora, o ábrela en Hoy › «Reservas en días que cierras» y toca «La atiendo igual».", en: "You are no longer open at that time. Propose another time, or open it in Today › “Bookings on days you close” and tap “I will still take it”." },
};
export type Turno = Pick<Persona, "mismo" | "wk"> & Partial<Pick<Persona, "lic">>; // sin `lic`, no se mira la licencia
export const trabaja = (x: Ctx, p: Turno, i: number, m: number, dur: number) => rangos(x, p, i).some(([a, z]) => a <= m && m + dur <= z);
function rangos(x: Ctx, p: Turno, i: number): [number, number][] {
  const ymd = fecha(x.hoy, i), dow = dowDe(ymd);
  if (p.lic != null && i >= p.lic) return []; // S-58 · ese día su licencia ya no vale
  if (i === 0 && x.cerradoHoy) return [];
  if (x.cerradoHasta && ymd <= x.cerradoHasta) return [];
  if (x.temporadas.length && !x.temporadas.some((t) => t.desde <= ymd && ymd <= t.hasta)) return [];
  const esp = x.especiales.find((e) => e.desde <= ymd && ymd <= e.hasta);
  if (esp?.closed) return [];
  if (esp && esp.ranges.length) return esp.ranges;
  if (!p.mismo && Array.isArray(p.wk) && p.wk.length === 7) { const t = p.wk[dow]; return t ? [[Math.round(t[0] * 60), Math.round(t[1] * 60)]] : []; }
  return x.horas[dow] ?? [];
}
export type Hueco = { m: number; l: string; free: boolean; who?: string };
export function huecos(x: Ctx, cand: Persona[], i: number, dur: number, buf: number, occ: Ocupa[]): Hueco[] {
  const ymd = fecha(x.hoy, i), step = dur >= 180 ? 60 : 30, desde = i === 0 ? x.now + 30 : -1;
  const porM = new Map<number, Hueco>();
  // Carga del día de cada uno: «Cualquiera» toma a quien tiene menos.
  const carga = new Map(cand.map((p) => [p.id, occ.filter((o) => o.m === p.id && o.ymd === ymd).reduce((n, o) => n + o.e - o.s, 0)]));
  for (const p of [...cand].sort((a, b) => (carga.get(a.id) ?? 0) - (carga.get(b.id) ?? 0))) {
    const mias = occ.filter((o) => o.m === p.id && o.ymd === ymd);
    for (const [a, z] of rangos(x, p, i)) {
      // 9n-7 · La última cita termina pol.corte minutos antes de cerrar (Panel › Citas); 0 = hasta el cierre.
      for (let t = Math.ceil(a / step) * step; t + dur <= z - (x.pol.corte ?? 0); t += step) {
        if (t < desde) continue;
        const libre = !mias.some((o) => t < o.e && o.s < t + dur + buf);
        const h = porM.get(t);
        if (!h) porM.set(t, { m: t, l: horaL(t), free: libre, who: libre ? p.id : undefined });
        else if (!h.free && libre) { h.free = true; h.who = p.id; }
      }
    }
  }
  // Las que están por asignar: si a esa hora los libres no alcanzan para ellas y para esta, la hora no se ofrece.
  const sin = occ.filter((o) => !o.m && o.ymd === ymd && (!o.pueden || cand.some((p) => o.pueden!.includes(p.id))));
  if (sin.length) for (const h of porM.values()) {
    const guardan = h.free ? sin.filter((o) => h.m < o.e && o.s < h.m + dur + buf).length : 0;
    if (guardan && cand.filter((p) => trabaja(x, p, i, h.m, dur) && !occ.some((o) => o.m === p.id && o.ymd === ymd && h.m < o.e && o.s < h.m + dur + buf)).length <= guardan) { h.free = false; h.who = undefined; }
  }
  return [...porM.values()].sort((a, b) => a.m - b.m);
}

export type HorasCita = {
  dias: { i: number; ymd: string; dow: number; num: string; off: boolean }[]; grupos: { k: "m" | "t" | "n"; sl: Hueco[] }[];
  sig: { i: number; m: number } | null; dur: number; cents: number | null;
  seFue?: true; // BEL-2 · la persona elegida ya no recibe citas o no hace ese servicio: no hay horas que enseñar, se elige otra
};
type Pedido = Eleccion & { con: string; i: number };
/* BEL-3 · Cambiar de persona una cita ya hecha: solo si para la persona nada cambia de dinero. El total y el depósito son los de SU cita (con lo que eligió entonces), y con una silla
   rentada de por medio no se pasa: el dinero es de quien renta. La misma cuenta dice a quién se le ofrece y a quién se le guarda. */
export type PorQueNo = "silla" | "precio" | "deposito";
type Vieja = { mid: string | null; kind: Persona["kind"] | null; dur: number; buf: number; total: number; dep: number; det: { cuenta?: string; sel?: Record<string, number>; adds?: { id: string }[] } };
function noSePasa(x: Ctx, s: ServicioPub, extras: ServicioPub[], v: Vieja, p: Persona): PorQueNo | null {
  if (p.id === v.mid) return null;
  if ((x.model === "chair" && (v.kind === "renter" || p.kind === "renter")) || (v.dep > 0 && (v.det.cuenta ?? (v.kind === "renter" ? "silla" : "negocio")) === "silla")) return "silla";
  const k = calcular(s, extras, { svc: s.id, opts: v.det.sel ?? {}, adds: (v.det.adds ?? []).map((a) => String(a.id)) }, p.id, true);
  if (!k || k.cents !== v.total) return "precio";
  return Math.min(p.dep, k.cents) !== v.dep ? "deposito" : null;
}
export const NO_OTRA: Record<PorQueNo, Bi> = {
  silla: { es: "Con sillas rentadas la cita no pasa a otra persona. Para ir con otra, cancela esta y pide una nueva.", en: "With rented chairs a booking cannot move to someone else. To see someone else, cancel this one and book again." },
  precio: { es: "El precio con esa persona es distinto al de tu cita. Elige otra.", en: "The price with that person is different from your booking. Pick someone else." },
  deposito: { es: "El depósito con esa persona es distinto al de tu cita. Elige otra.", en: "The deposit with that person is different from your booking. Pick someone else." },
};
/* `sinOp`: la cita propia que se está cambiando. Su duración, su margen y su total son los que ya tiene. */
export async function preparar(c: Q, negocio: string, q: Pedido, sinOp?: string | null) {
  const x = await contexto(c, negocio, CITA_LOCAL);
  if (!x) return null;
  const G = await gente(c, x);
  const { servicios: S, extras } = await servicios(c, x, G, sinOp ?? null);
  const s = S.find((v) => v.id === q.svc);
  if (!s) return null;
  const v = sinOp ? (await c.query<Vieja>(`select o.member_id::text as mid, m.kind, coalesce(o.duration_min, 30) as dur, o.buffer_min as buf, o.total_cents as total, o.deposit_cents as dep, o.details as det
       from operations o left join business_members m on m.id = o.member_id where o.id = $1::bigint and o.business_id = $2 and o.kind = 'appointment'`, [sinOp, negocio])).rows[0] ?? null : null;
  const todos = G.filter((p) => p.recibe && s.hacen.some((h) => h.id === p.id));
  const noVan = v ? todos.flatMap((p) => { const por = noSePasa(x, s, extras, v, p); return por ? [{ id: p.id, corto: p.corto, por }] : []; }) : [];
  const hacen = todos.filter((p) => !noVan.some((n) => n.id === p.id));
  // BEL-2 · La persona elegida, o nadie: si ya no recibe citas o no hace el servicio, no se cambia por otra.
  const elegido = q.con !== "any" ? hacen.find((p) => p.id === q.con) ?? null : null;
  const seFue = q.con !== "any" && !todos.some((p) => p.id === q.con), porQueNo = noVan.find((n) => n.id === q.con)?.por ?? null;
  // Con sillas rentadas siempre se elige con quién; con empleados, «Cualquiera» si el negocio lo deja.
  const cand = elegido ? [elegido] : q.con !== "any" || x.model === "chair" ? [] : hacen;
  const calc: ReturnType<typeof calcular> = v ? { cents: v.total, dur: v.dur, base: v.total, ol: [], al: [] } : calcular(s, extras, q, elegido?.id ?? null, !!sinOp);
  // El tiempo entre citas: el del servicio (no se le muestra al cliente).
  const buf = v ? v.buf : (await c.query<{ b: number }>(`select buffer_min as b from items where id = $1::bigint`, [s.id])).rows[0]?.b ?? 0;
  const occ = await ocupadas(c, x, sinOp, !elegido);
  /* Las horas de un día. Al cambiar una cita con «Cualquiera», a la hora en que quien la tiene está libre, sigue siendo suya. */
  const horas = (i: number): Hueco[] => {
    const L = calc ? huecos(x, cand, i, calc.dur, buf, occ) : [], yo = v && !elegido ? cand.find((p) => p.id === v.mid) : null;
    if (!yo || !calc) return L;
    const mias = new Set(huecos(x, [yo], i, calc.dur, buf, occ).filter((h) => h.free).map((h) => h.m));
    return L.map((h) => (mias.has(h.m) ? { ...h, who: yo.id } : h));
  };
  return { x, G, s, extras, cand, elegido, calc, buf, occ, horas, seFue, porQueNo, van: hacen.map((p) => p.id), noVan };
}
/* Al aceptar un cambio: ¿esa persona sigue haciendo el servicio de la cita? Sin nadie marcado, lo hace cualquiera que recibe citas. */
export async function haceServicio(c: Q, svc: unknown, persona: string): Promise<boolean> {
  const item = enteroONulo(svc);
  if (!item) return true;
  return (await c.query<{ si: boolean }>(`select not exists (select 1 from staff_services s where s.item_id = $1::bigint and ${MARCA_LIBRE}) or exists (select 1 from staff_services s where s.item_id = $1::bigint and s.member_id = $2::uuid) as si`, [item, persona])).rows[0]!.si;
}
/* A quién se le puede pasar esta cita al cambiarla, y a quién no y por qué (la pantalla lo dice). */
export async function personasAlCambiar(negocio: string, svc: string, op: string): Promise<{ van: string[]; noVan: { corto: string; por: PorQueNo }[] }> {
  const P = await preparar(db(), negocio, { svc, opts: {}, adds: [], con: "any", i: 0 }, op);
  return { van: P?.van ?? [], noVan: (P?.noVan ?? []).map(({ corto, por }) => ({ corto, por })) };
}
export async function idCita(userId: string, numero: string) {
  return (await db().query<{ id: string }>(`select id::text from operations where number = $1 and user_id = $2 and kind = 'appointment'`, [numero, userId])).rows[0]?.id ?? null;
}
export async function horasCita(negocio: string, q: Pedido, sinOp?: string | null): Promise<HorasCita | null> {
  const c = db(), P = await preparar(c, negocio, q, sinOp);
  if (P?.seFue) return { dias: [], grupos: [], sig: null, dur: 0, cents: null, seFue: true };
  if (!P || !P.calc || !P.cand.length) return null;
  const { x, calc, horas } = P;
  const i = Math.max(0, Math.min(DIAS - 1, Math.floor(q.i) || 0));
  const dias = Array.from({ length: DIAS }, (_, k) => {
    const ymd = fecha(x.hoy, k);
    return { i: k, ymd, dow: dowDe(ymd), num: String(Number(ymd.slice(8))), off: !horas(k).some((h) => h.free) };
  });
  const sl = horas(i);
  const grupos = ([["m", (m: number) => m < 720], ["t", (m: number) => m >= 720 && m < 1020], ["n", (m: number) => m >= 1020]] as const)
    .map(([k, f]) => ({ k, sl: sl.filter((h) => f(h.m)).map((h) => (q.con === "any" ? h : { ...h, who: undefined })) })).filter((g) => g.sl.length);
  let sig: HorasCita["sig"] = null;
  if (!sl.some((h) => h.free)) for (let k = i + 1; k < DIAS && !sig; k++) { const h = horas(k).find((z) => z.free); if (h) sig = { i: k, m: h.m }; }
  return { dias, grupos, sig, dur: calc.dur, cents: calc.cents };
}

/* Próxima hora libre de cada persona para un servicio típico de 40 min (pestaña Servicios › Por barbero, la hoja). */
export async function proximas(negocio: string, dur = 40): Promise<Record<string, { i: number; m: number } | null>> {
  const pool = db(), x = await contexto(pool, negocio, CITA_LOCAL);
  if (!x) return {};
  const [G, occ] = await Promise.all([gente(pool, x), ocupadas(pool, x)]);
  const out: Record<string, { i: number; m: number } | null> = {};
  for (const p of G.filter((z) => z.recibe)) {
    out[p.id] = null;
    for (let k = 0; k < DIAS && !out[p.id]; k++) { const h = huecos(x, [p], k, dur, 0, occ).find((z) => z.free); if (h) out[p.id] = { i: k, m: h.m }; }
  }
  return out;
}

/* ── Enviar la solicitud (o la cita, si confirma al instante) ── */
export type CitaIn = Pedido & { vistoGratis?: boolean; visto?: Visto | null;
  m: number; para: "me" | "other" | "kid"; nombre?: string; edad?: string; nota?: string; sms?: boolean; pm?: string | null; clave: string; fotos?: string[]; cambiar?: string | null; tutor?: boolean; tutorV?: string; // tutor: Ni-1, «Soy su mamá, papá o tutor legal» y la versión que leyó
  conNota?: boolean; // BEL-3 · al cambiar una cita, la pantalla enseñó la nota que ya tenía: vacía quiere decir «sin nota». Una página abierta de antes no lo manda, y su nota vacía no borra nada
  donde?: "local" | "dom"; lugar?: EntradaLugar | null; // BEL-4 · dónde es: lo que eligió («ambos») y la dirección, una suya o una nueva. Lo decide el servidor
  resp?: string[]; mayor?: boolean; // S-1 · las respuestas a las preguntas del servicio, por posición, y «tiene la edad que pide el servicio»
};
type ResCita = { ok: true; numero: string; st: "pend" | "ok"; cambio?: "pend"; movida?: true } | { ok: false; msg: Bi; tarjeta?: true; hora?: true; precio?: true; persona?: true; lugar?: true; entrar?: true; verificar?: import("./pagos/pasarela").Verificar };
const no = (es: string, en: string, x: { tarjeta?: true; hora?: true; precio?: true; persona?: true; lugar?: true } = {}): ResCita => ({ ok: false, msg: { es, en }, ...x });

export async function enviarCita(userId: string, negocio: string, f: CitaIn, entorno: string): Promise<ResCita> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.svc)) || !(f?.con === "any" || UUID.test(String(f?.con)))) return no("Revisa tu cita y vuelve a intentarlo.", "Check your booking and try again.");
  const para = ["me", "other", "kid"].includes(f.para) ? f.para : "me";
  const nombre = String(f.nombre ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (para !== "me" && !f.cambiar && nombre.length < 2) return no("Falta el nombre.", "Name missing.");
  const nota = String(f.nota ?? "").trim().slice(0, 280);
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  // Ni-1 · Para un niño: lo declara su tutor y sus datos van cifrados a su sitio, nunca a la operación (lib/ninos-privado.ts). Al cambiar la hora no se vuelve a pedir ni a guardar.
  let nino: DatosNino | null = null, tutorV = "";
  if (para === "kid" && !f.cambiar) {
    const { TUTOR } = await import("./inscripciones-comun"), { limpiarNinoCita } = await import("./ninos-privado");
    if (f.tutor !== true || f.tutorV !== TUTOR.v) return no("Confirma que eres su mamá, papá o tutor legal. Si no ves esa casilla, recarga la página.", "Confirm you are the parent or legal guardian. If you do not see that box, reload the page.");
    const n = limpiarNinoCita({ nombre, rango: f.edad, nota });
    if (!n.ok) return no(n.es, n.en);
    nino = n.v; tutorV = TUTOR.v;
  }
  const m = Math.floor(Number(f.m)), i = Math.floor(Number(f.i));
  if (!(m >= 0 && m < 1440 && i >= 0 && i < DIAS)) return no("Elige día y hora.", "Choose day and time.");
  const adds = Array.isArray(f.adds) ? f.adds.map(String).filter((a) => ID.test(a)).slice(0, 10) : [];
  const fotos = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos.length > 3) return no("Hasta 3 fotos.", "Up to 3 photos.");
  const opts: Record<string, number> = {};
  for (const [k, v] of Object.entries(f.opts && typeof f.opts === "object" ? f.opts : {})) if (/^[0-2]$/.test(k) && Number.isInteger(v) && v >= 0 && v < 5) opts[k] = v;

  // Seguridad · S-65 · sobre qué es la llave: el negocio, o la cita que se cambia
  const cambia = typeof f.cambiar === "string" && /^C-\d{1,10}$/.test(f.cambiar) ? f.cambiar : null, sobre = cambia ? `${negocio}:${cambia}` : negocio;
  const c = await db().connect();
  let retenido: Retenida | null = null, mandado = false; // mandado: ya se pidió guardar la cita (si falla después, no se sabe si quedó)
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number, st: ya.status === "confirmed" ? "ok" : "pend" }; }
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "cita", sobre); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    // Cambiar la hora no guarda la llave en la cita: si esta ya la cambió, contesta cómo quedó y no la mueve otra vez.
    if (cambia && (await llaveHecha(c, userId, f.clave))) {
      const o = (await c.query<{ st: string; pide: boolean }>(`select o.status as st, exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open') as pide from operations o where o.number = $1 and o.user_id = $2::uuid`, [cambia, userId])).rows[0];
      await c.query("rollback");
      return { ok: true, numero: cambia, st: o?.st === "pending" ? "pend" : "ok", ...(o?.pide ? { cambio: "pend" as const } : {}) };
    }
    // Un candado por negocio: la hora se revisa y se toma sin que otra solicitud se cruce.
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    // 24 dic · Otra vez con el candado: el doble toque que esperaba encuentra la cita del primero y no toca su retención.
    const yaD = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (yaD) { await c.query("rollback"); return { ok: true, numero: yaD.number, st: yaD.status === "confirmed" ? "ok" : "pend" }; }
    // Cambiar una cita propia (pendiente o confirmada): mismo servicio, mismo total y lo que eligió; su hora actual no cuenta como ocupada.
    const cam = typeof f.cambiar === "string" && /^C-\d{1,10}$/.test(f.cambiar) ? (await c.query<{ id: string; number: string; status: string; mid: string; svc: string; start: string; mins: number; detail: string | null; nino: boolean }>(
      `select id::text, number, status, coalesce(details->>'para' = 'kid', false) as nino, member_id::text as mid, details->>'svcId' as svc, scheduled_at::text as start, floor(extract(epoch from scheduled_at - now()) / 60)::int as mins, status_detail as detail from operations
        where number = $1 and user_id = $2 and kind = 'appointment' and business_id = $3 for update`, [f.cambiar, userId, negocio])).rows[0] ?? null : null;
    if (f.cambiar && (!cam || !["pending", "confirmed"].includes(cam.status) || cam.detail || cam.svc !== f.svc)) { await c.query("rollback"); return no("Esa cita ya no se puede cambiar desde aquí.", "That booking can no longer be changed here."); }
    const freno = cam ? await frenoPorReclamo(c, cam.id, "cliente") : null; if (freno) { await c.query("rollback"); return no(freno.es, freno.en); } // S-85
    const P = await preparar(c, negocio, { svc: f.svc, opts, adds, con: f.con, i }, cam?.id ?? null);
    if (!P) { await c.query("rollback"); return no("Ese servicio ya no está disponible.", "That service is no longer available."); }
    const cambio = precioCambio(f.vistoGratis, P.s);
    if (cambio) { await c.query("rollback"); return no(cambio.es, cambio.en, { precio: true }); }
    const off0 = await puede(c, P.x), off = cam && off0 === "tope" ? null : off0; // cambiar la hora no gasta otra solicitud del mes: ya se contó al reservarla
    if (off) { await c.query("rollback"); return off === "tope" ? no(`${P.x.name} no recibe más citas en línea este mes. Llama para pedir tu hora.`, `${P.x.name} takes no more online bookings this month. Call for a time.`) : no(`${P.x.name} no toma citas en línea por ahora: llama o pasa por el local.`, `${P.x.name} is not taking online bookings right now: call or stop by.`); }
    if (P.seFue) { await c.query("rollback"); return no("Esa persona ya no recibe citas. Elige otra.", "That person no longer takes bookings. Pick someone else.", { persona: true }); }
    if (P.porQueNo) { await c.query("rollback"); return no(NO_OTRA[P.porQueNo].es, NO_OTRA[P.porQueNo].en, { persona: true }); }
    if (!P.cand.length) { await c.query("rollback"); return no("Elige con quién.", "Choose who."); }
    if (!P.calc) { await c.query("rollback"); return no("Elige las opciones del servicio.", "Choose the service options."); }
    const h = P.horas(i).find((z) => z.m === m);
    if (!h?.free || !h.who) { await c.query("rollback"); return no("Esa hora ya no está libre. Elige otra.", "That time is no longer open. Pick another.", { hora: true }); }
    const quien = P.G.find((p) => p.id === h.who)!;
    // Con «Cualquiera» el precio es el de quien queda (con empleados es el mismo del local).
    const calc = cam ? P.calc : calcular(P.s, P.extras, { svc: f.svc, opts, adds }, quien.id, !!cam);
    if (!calc) { await c.query("rollback"); return no("Con esas opciones no hay precio con esa persona. Elige otra opción u otra persona.", "Those options have no price with that person. Choose another option or person."); }
    if (cam) {
      const ymd0 = fecha(P.x.hoy, i), abierta = await propuestaAbierta(c, cam.id); // una sola, de cualquiera de los dos lados
      if (abierta) { await c.query("rollback"); return { ok: false, msg: YA_HAY_PROPUESTA[abierta] }; }
      // BEL-3 · Se guarda lo que enseñó Revisa: la hora, la persona y la nota.
      const NP = await import("./ninos-privado"), otra = quien.id !== cam.mid;
      const N = f.conNota === true || nota ? await NP.notaNueva(c, { usuario: userId }, cam.id, cam.nino, nota) : { ok: true as const, v: null };
      if (!N.ok) { await c.query("rollback"); return no(N.es, N.en); }
      const mas = { es: `${otra ? ` con ${quien.corto}` : ""}${N.v != null ? " · nota nueva" : ""}`, en: `${otra ? ` with ${quien.corto}` : ""}${N.v != null ? " · new note" : ""}` };
      if (cam.status === "pending" || (quien.auto && !cambioTarde(cam, P.x.pol.cxh))) {
        const tarde = await noCabeMover(c, cam.id);
        if (tarde) { await c.query("rollback"); return { ok: false, msg: tarde }; }
        const movida = await moverHora(c, { id: cam.id, ymd: ymd0, m, tz: P.x.tz, con: quien.id, por: { evento: "changed", actor: "user", id: userId, nota: { es: `Cambió a ${horaL(m)}${mas.es}`, en: `Moved to ${horaL(m)}${mas.en}` } } });
        if (!movida) { await c.query("rollback"); return no("Esa cita ya no se puede cambiar desde aquí.", "That booking can no longer be changed here."); }
        if (N.v != null) { const g = await NP.ponerNotaCita(c, { usuario: userId }, cam.id, cam.nino, N.v); if (!g.ok) { await c.query("rollback"); return no(g.es, g.en); } }
        await cerrarLlave(c, userId, f.clave, "cita", sobre, { numero: cam.number }); // Seguridad · S-65
        await c.query("commit");
        return { ok: true, numero: cam.number, st: cam.status === "pending" ? "pend" : "ok", movida: true };
      }
      // La propuesta lleva a la persona y dice SI la nota cambia; el texto va cifrado aparte (ninos-privado › pedirNotaCita), nunca en ella.
      const prop = (await c.query<{ id: string }>(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
                     values ($1::bigint, 'time', $2::jsonb, $3, 'customer', ${PLAZO_CAMBIO("$8", "$4::timestamptz", EN("$5", "$6", "$7"))}) returning id::text`,
        [cam.id, JSON.stringify({ ymd: ymd0, m, member: quien.id, ...(N.v != null ? { nota: true } : {}) }), userId, cam.start, ymd0, m, P.x.tz, P.x.id])).rows[0]!.id;
      if (N.v != null) { const g = await NP.pedirNotaCita(c, { usuario: userId }, cam.id, cam.nino, { de: prop, t: N.v }); if (!g.ok) { await c.query("rollback"); return no(g.es, g.en); } }
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'change_requested', 'user', $2, $3::jsonb)`,
        [cam.id, userId, mas.es ? JSON.stringify({ es: `Pidió cambiar la hora${mas.es}`, en: `Asked to change the time${mas.en}` }) : null]);
      await cerrarLlave(c, userId, f.clave, "cita", sobre, { numero: cam.number }); // Seguridad · S-65
      await c.query("commit");
      return { ok: true, numero: cam.number, st: "ok", cambio: "pend" };
    }
    // S-1 · Lo que pide el perfil de la subcategoría, leído del servicio (nunca de la pantalla) y ANTES de retener la tarjeta: edad mínima, foto y respuestas.
    const edadMin = await edadMinima(negocio, [P.s.id, ...calc.al.map((a) => a.id)], c), A = await askServicio(negocio, P.s.id, c), R = respuestasDe(f.resp, A?.preguntas ?? []);
    if (edadMin && para === "kid") { await c.query("rollback"); return no(`Este servicio es solo para mayores de ${edadMin} años.`, `This service is only for people ${edadMin} or older.`); }
    if (edadMin && f.mayor !== true) { await c.query("rollback"); return no(`Confirma que la persona tiene ${edadMin} años o más.`, `Confirm the person is ${edadMin} or older.`); }
    if (!R.ok) { await c.query("rollback"); return { ok: false, msg: R.msg }; }
    if (A?.ask.fotos === "req" && !fotos.length) { await c.query("rollback"); return no("Agrega al menos una foto.", "Add at least one photo."); }
    /* BEL-4 · Dónde es, antes de retener la tarjeta y en esta misma transacción. Quien solo va a domicilio siempre pide la dirección (una página abierta de antes no la trae: vuelve a Detalles,
       y al ir con `precio` se refresca); con local y a domicilio, la que eligió. Tiene que ser suya o existir, quedar en la zona de SU radio, y el servicio poder hacerse en ese estado. */
    const D = await domicilioDe(c, negocio), casa = D?.modo === "casa" || f.donde === "dom" || (!!f.lugar && f.donde !== "local");
    let lugar: Lugar | null = null;
    if (casa) {
      const falla = async (es: string, en: string) => { await c.query("rollback"); return no(es, en, { lugar: true, precio: true }); };
      if (!D?.listo) return falla(`${P.x.name} no recibe reservas a domicilio en línea por ahora. Escríbele.`, `${P.x.name} is not taking at-home bookings online right now. Message them.`);
      const l = await lugarDomicilio(c, userId, f.lugar, negocio, [P.s.id, ...calc.al.map((a) => a.id)]);
      if (!l.ok) return falla(l.msg.es, l.msg.en);
      lugar = l.lugar;
    }
    const dep = Math.min(quien.dep, calc.cents), subio = subioLoVisto(f.visto, { total: calc.cents, dep, cxh: P.x.pol.cxh });
    if (subio) { await c.query("rollback"); return no(subio.es, subio.en, { precio: true }); }
    const auto = quien.auto, ymd = fecha(P.x.hoy, i);
    const tope = await topeSolicitudes(c, userId, P.x, dep > 0);
    if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }
    const numero = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
    // Depósito: se retiene antes de guardar la cita (si el banco la rechaza, no hay cita).
    // 24 dic · Las fotos se miran y se bloquean ANTES de retener: la que ya no está no deja una retención a medias.
    if (!(await fotosListas(c, userId, fotos))) {
      await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again.");
    }
    // Si el depósito o la tarjeta cambian después de verificar con el banco (3-D Secure), la pasarela suelta lo de antes y retiene lo de ahora (soltarPrevioDeOtroMonto y, por `pago`, soltarOtrasDelPago).
    let ret: Awaited<ReturnType<typeof pasarela.retener>> | null = null, fee = 0;
    if (dep > 0) {
      const pm = typeof f.pm === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(f.pm) ? f.pm : null;
      if (!pm || !quien.cuenta) { await c.query("rollback"); return no(...AHORA_PIDE, { tarjeta: true, precio: true }); }
      fee = Math.min(await comision(c, "cita", dep), dep);
      const tv = await tarjetaParaCobrar(userId, pm);
      if (!tv.ok) { await c.query("rollback"); return no(tv.mensaje.es, tv.mensaje.en); }
      const cliente = await pasarela.cliente(userId, pm).catch(() => null);
      // La llave es la del intento con su tarjeta (sin el monto: con otro, la pasarela suelta lo de antes); su metadata no cambia entre intentos (con el número de cita, que cambia, Stripe rechaza la repetición).
      ret = await pasarela.retener({ centavos: dep, comision: fee, destino: quien.cuenta, pm, cliente, pago: `cita-${f.clave}-`, idem: `cita-${f.clave}-${pm.slice(-24)}`, usuario: { id: userId, negocio: P.x.id, ciudad: P.x.city }, meta: { booking_key: f.clave, business_id: P.x.id } });
      if (!ret.ok) { await c.query("rollback"); return no(ret.mensaje.es, ret.mensaje.en, { tarjeta: true }); }
      retenido = { pi: ret.pi, que: { es: `Cita ${numero} (se retuvo el depósito y no se guardó)`, en: `Appointment ${numero} (deposit held and not saved)` }, monto: dep, persona: userId, negocio: P.x.id, ciudad: P.x.city, llave: `cita-${f.clave}-${pm.slice(-24)}` };
      if (ret.estado === "accion") { await c.query("rollback"); const r0 = retenido; retenido = null; return bancoPide(ret, r0); }
      await c.query("savepoint retenida"); // 24 dic · un fallo de aquí en adelante no suelta el candado del negocio: la retención se suelta antes de que otro envío pueda tomarla
    }
    const det = {
      svc: P.s.name, svcId: P.s.id, opts: calc.ol, adds: calc.al.map((a) => ({ id: a.id, name: a.name, cents: a.cents })), para, ...(nino ? { guardian_v: tutorV, guardian_at: new Date().toISOString() } : { nombre: para === "me" ? null : nombre }),
      sms: f.sms !== false, cualquiera: f.con === "any", base: calc.base, sel: opts, ...(edadMin ? { mayor: edadMin } : {}), ...(P.s.desde ? { desde: true } : {}), ...(P.s.gratis && !calc.cents ? { gratis: true } : {}),
      ...(lugar ? { dom: true } : {}), // BEL-4 · es a domicilio; la dirección va en sus columnas, nunca aquí
      ...(dep > 0 ? { cuenta: cadaSilla(P.x.model) && quien.kind === "renter" ? "silla" : "negocio" } : {}), // dónde quedó el depósito, aunque después cambie cómo trabaja el negocio
      ...(auto && dep > 0 ? { depPorDecir: "nuevo" } : {}), // lo que se le dice del depósito sale del cobro (lib/cita-deposito.ts)
    };
    const op = (await c.query<{ id: string }>(
      `${PLAZO_CITA("$3", EN("$7", "$8", "$9"))}
       insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, customer_note, details,
                               subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, answer_from, answer_h, confirmed_at, answered_at, free_quota_month, client_key, is_test, customer_answers)
       values ($1, 'appointment', $2, $3, $4, $5, $6, ($7::date + make_interval(mins => $8::int)) at time zone $9, $10, $11, nullif($12, ''), $13::jsonb,
               $14, $14, $15, $16, case when $6 = 'pending' then (select vence from z) end, case when $6 = 'pending' then (select abre from z) end, case when $6 = 'pending' then (select horas from z) end,
               case when $6 = 'confirmed' then now() end, case when $6 = 'confirmed' then now() end, $17, $18, $19, $20::jsonb) returning id::text`,
      [numero, P.x.city, P.x.id, userId, quien.id, auto ? "confirmed" : "pending", ymd, m, P.x.tz, calc.dur, P.buf, nino ? "" : nota, JSON.stringify(det),
        calc.cents, dep, dep > 0 ? "app" : "local", P.x.plan === "pro" ? null : P.x.mes, f.clave, entorno !== "produccion", nino ? null : R.v ? JSON.stringify(R.v) : null])).rows[0]!.id;
    if (lugar) await guardarLugar(c, op, lugar); // BEL-4 · en la misma transacción
    if (nino) { await ponerAcceso(c, { usuario: userId }); await (await import("./ninos-privado")).guardarNinoCita(c, op, { ...nino, resp: R.v }); }
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, 1, $4, $4, 0, $5::jsonb)`,
      [op, P.s.id, JSON.stringify(P.s.name), calc.base + calc.ol.reduce((n, o) => n + o.p, 0), JSON.stringify(calc.ol.map((o) => ({ g: o.g, o: o.o, cents: o.p })))]);
    for (const a of calc.al) await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, 1, $4, $4, 0, '[]'::jsonb)`, [op, a.id, JSON.stringify(a.name), a.cents]);
    if (ret?.ok) await registrarRetencion(c, { opId: op, userId, negocio: P.x.id, city: P.x.city, total: dep, comision: fee, r: ret, pm: f.pm ?? undefined, kind: "deposit" });
    // Fotos de referencia: pasan de la persona a la cita (solo las suyas, recién subidas).
    if (fotos.length) {
      const ok = await c.query(`update media set owner_kind = 'appointment', owner_id = $1, sort = array_position($3::uuid[], id)
                                 where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [op, userId, fotos]);
      if (ok.rowCount !== fotos.length) { if (retenido) { await c.query("rollback to savepoint retenida"); await soltarSuelta(retenido.pi, { ...retenido, sinGuardar: true }); retenido = null; } await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [op, userId]);
    if (auto) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify({ es: "Confirmada al instante", en: "Confirmed instantly" })]);
    // Ya no hace falta avisarle de una hora libre ese día en este negocio.
    await c.query(`update appointment_alerts set removed_at = now() where user_id = $1 and business_id = $2 and day = $3::date and removed_at is null`, [userId, P.x.id, ymd]);
    await cerrarLlave(c, userId, f.clave, "cita", sobre, { numero }); // Seguridad · S-65
    mandado = true;
    await c.query("commit");
    retenido = null;
    if (auto && dep > 0) await cobrarOperacion(op); // confirma al instante: el depósito se cobra al confirmar
    return { ok: true, numero, st: auto ? "ok" : "pend" };
  } catch (e) {
    // Se retuvo y la cita no se guardó: se suelta con el candado del negocio todavía puesto, así el doble toque que espera retiene de nuevo.
    if (retenido && !mandado) { await c.query("rollback to savepoint retenida").catch(() => undefined); await soltarSuelta(retenido.pi, { ...retenido, sinGuardar: true }); retenido = null; }
    await c.query("rollback").catch(() => undefined);
    if (retenido) await soltarSuelta(retenido.pi, retenido); // falló al guardar: primero se mira si la cita quedó
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  } finally {
    c.release();
  }
}

/* «Avísame si se libera una hora»: una por persona, negocio, con quién y día. Con alguien elegido, tiene que ser una persona activa de ese negocio. Hasta ALERTAS_VIVAS por cuenta (de hoy en
   adelante y sin avisar todavía), contadas con el candado de la persona. */
const ALERTAS_VIVAS = 10;
export async function alertaHora(userId: string, negocio: string, con: string, i: number, on: boolean): Promise<{ on: boolean; msg?: Bi }> {
  const x = await contexto(db(), negocio);
  if (!x || !(i >= 0 && i < DIAS)) return { on: false };
  const ymd = fecha(x.hoy, Math.floor(i)), mid = UUID.test(con) ? con : null;
  if (!on) {
    await db().query(`update appointment_alerts set removed_at = now() where user_id = $1 and business_id = $2 and coalesce(member_id::text, '') = coalesce($3, '') and day = $4::date and removed_at is null`, [userId, x.id, mid, ymd]);
    return { on: false };
  }
  const c = await db().connect();
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [userId]);
    const r = (await c.query<{ esta: boolean; persona: boolean; vivas: number }>(
      `select exists (select 1 from appointment_alerts where user_id = $1 and business_id = $2 and member_id is not distinct from $3::uuid and day = $4::date and removed_at is null) as esta,
              (select count(*)::int from appointment_alerts where user_id = $1 and removed_at is null and notified_at is null and day >= $5::date) as vivas,
              ($3::uuid is null or exists (select 1 from business_members where id = $3::uuid and business_id = $2 and status = 'active')) as persona`, [userId, x.id, mid, ymd, x.hoy])).rows[0]!;
    const msg = r.esta ? null : !r.persona ? { es: "Esa persona ya no atiende en este negocio. Elige otra.", en: "That person no longer works at this business. Choose someone else." }
      : r.vivas >= ALERTAS_VIVAS ? { es: `Puedes tener hasta ${ALERTAS_VIVAS} avisos de hora libre a la vez. Quita uno o llama al negocio.`, en: `You can have up to ${ALERTAS_VIVAS} open-time alerts at once. Remove one or call the business.` } : null;
    if (!msg && !r.esta) await c.query(`insert into appointment_alerts (user_id, business_id, member_id, day) values ($1, $2, $3, $4::date) on conflict do nothing`, [userId, x.id, mid, ymd]);
    await c.query("commit");
    return msg ? { on: false, msg } : { on: true };
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}
export async function alertaDe(userId: string, negocio: string, con: string, i: number) {
  const x = await contexto(db(), negocio);
  if (!x) return false;
  const r = await db().query(`select 1 from appointment_alerts where user_id = $1 and business_id = $2 and coalesce(member_id::text, '') = coalesce($3, '') and day = $4::date and removed_at is null`,
    [userId, x.id, UUID.test(con) ? con : null, fecha(x.hoy, Math.floor(i))]);
  return !!r.rowCount;
}

/* Avisos al enviar: al negocio (solicitud o cita confirmada) y al cliente si quedó confirmada. */
export async function avisarCitaNueva(numero: string, cliente: string) {
  const o = (await db().query<{ biz: string; uid: string; negocio: string; st: string; svc: string; svc_en: string; dia: string; dia_en: string; hora: string; con: string | null; cualquiera: boolean; resp: number; dep: number; dom: boolean; neutro: boolean }>(
    `select ${OPERACION_DELICADA("o")} as neutro, o.business_id as biz, o.user_id::text as uid, b.name as negocio, o.status as st, coalesce(o.details #>> '{svc,es}', '') as svc,
            coalesce(nullif(o.details #>> '{svc,en}', ''), o.details #>> '{svc,es}', '') as svc_en,
            to_char(o.scheduled_at at time zone c.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone c.timezone, 'FMMM/FMDD') as dia_en, to_char(o.scheduled_at at time zone c.timezone, 'FMHH12:MI AM') as hora, m.display_name as con,
            coalesce((o.details->>'cualquiera')::boolean, false) as cualquiera, coalesce(case when b.svc_model = 'chair' then m.chair_response_min end, p.response_min, 30) as resp, o.deposit_cents as dep, coalesce(o.details->>'dom' = 'true' and not (o.details ? 'rubro'), false) as dom
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id left join business_members m on m.id = o.member_id
       left join booking_policies p on p.business_id = o.business_id where o.number = $1 and o.kind = 'appointment'`, [numero]).catch(() => ({ rows: [] }))).rows[0];
  if (!o) return;
  const { avisar, avisarNegocio } = await import("./avisos");
  /* 25 nov (revisión de 8d7d0c1) · El primer aviso de la cita sale en el idioma de quien lo recibe: servicio, día (MM/DD en inglés), « con Ana» / « with Ana» y el depósito con usd. */
  const con = o.con ? { es: ` con ${o.con.split(" ")[0]}`, en: ` with ${o.con.split(" ")[0]}` } : { es: "", en: "" };
  const dia = { es: o.dia, en: o.dia_en };
  const href = `/panel/${o.biz}/hoy?det=cita:${numero}`;
  const { venceDeAviso } = await import("./plazo-negocio");
  await avisarNegocio(o.biz, o.st === "confirmed" ? "biz_cita_ok" : "biz_cita", { cliente, servicio: o.neutro ? SIN_SERVICIO : svcDom({ es: o.svc, en: o.svc_en }, o.dom), dia, hora: o.hora, con, min: o.resp, ...(o.st === "confirmed" ? {} : await venceDeAviso(numero)) }, { href, ref: ["appointment", numero] });
  // 24 dic · Con depósito, lo que se dice sale de lo que pasó con el cobro (lib/cita-deposito.ts).
  if (o.st === "confirmed" && o.dep > 0) return (await import("./cita-deposito")).decirDeposito(numero);
  if (o.st === "confirmed") await avisar(o.uid, "cita_ok", { negocio: o.negocio, dia, hora: horaDom(o.hora, o.dom), dep: usd(o.dep) }, { href: `/cita/${numero}`, ref: ["appointment", numero] });
}

/* ── La cita (APP-NEG-CITA): solo la ve quien la pidió. ── */
export type ProgresoPaso = { p: string; hora: string; dia: Bi | null };
/* 21 dic (Auto D-3, cambio 4) · Lo único que el cliente lee de operation_events: el tipo de paso (lista blanca) y la hora en que pasó. Nunca `note` ni `actor`
   (el taller deja ahí notas internas y quién del equipo lo hizo; por ejemplo un cobro que no se pudo renovar). Con el user_id de la sesión: la cita ha de ser SUYA.
   El refresco automático de /cita/[num] vuelve a pasar por aquí (router.refresh). Guardián progresoSinNota. */
const PASO_DE_EVENTO: Record<string, string> = { on_the_way: "road", arrived: "in", received: "in", estimate_sent: "est", lines_approved: "work", started: "work", ready: "ready", done: "done" };
export async function progresoCita(userId: string, numero: string): Promise<ProgresoPaso[]> {
  if (!/^C-\d{1,10}$/.test(numero)) return [];
  const R = (await qAcceso<{ kind: string; hora: string; dia_es: string; dia_en: string; hoy: boolean }>({ usuario: userId },
    `select e.kind, to_char(e.at at time zone c.timezone, 'FMHH12:MI AM') as hora, to_char(e.at at time zone c.timezone, 'FMDD/FMMM') as dia_es, to_char(e.at at time zone c.timezone, 'FMMM/FMDD') as dia_en,
            (e.at at time zone c.timezone)::date = (now() at time zone c.timezone)::date as hoy
       from operation_events e join operations o on o.id = e.operation_id join cities c on c.id = o.city_id
      where o.number = $1 and o.user_id = $2 and o.kind = 'appointment' and e.kind = any($3::text[]) order by e.at, e.id`, [numero, userId, Object.keys(PASO_DE_EVENTO)])).rows;
  const vistos = new Set<string>(), out: ProgresoPaso[] = [];
  for (const e of R) { const p = PASO_DE_EVENTO[e.kind]!; if (vistos.has(p)) continue; vistos.add(p); out.push({ p, hora: e.hora, dia: e.hoy ? null : { es: e.dia_es, en: e.dia_en } }); }
  return out;
}

export type CitaVista = {
  gratis: boolean; // 0536 · el negocio marcó el servicio «Gratis»
  garantiaSinCargo: boolean; // 27 dic · la visita que vuelve sin cargo por garantía (nació a $0): lib/cita-cubierta.ts
  numero: string; st: "pend" | "ok" | "alt" | "no" | "exp" | "cx" | "done"; negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; telefono: string | null; foto: string | null };
  model: CitasPublica["model"]; con: { nombre: string; corto: string; silla: number | null; foto: string | null } | null; silla: Bi;
  svc: Bi; opts: { g: Bi; o: Bi; p: number }[]; adds: { name: Bi; cents: number }[]; ymd: string; i: number; m: number; dur: number; total: number; desde: boolean; hasta: number | null; precioPuesto: boolean; /* 22 dic (D4) · Belleza: reservó con «desde» y el negocio puso el precio final al cerrar */ dep: number;
  para: "me" | "other" | "kid"; purga: number | null; /* Ni-1 · días del borrado, solo si guarda datos de un niño */ nombre: string | null; edad: string | null; nota: string | null; fotos: string[]; auto: boolean; resp: number; exp: number;
  enviada: number; contestada: number | null; cancelada: number | null; /* AUT-71 */ tarjeta: string | null; pago: string | null; cxPor: string | null;
  // 9v (sexta tanda) · El depósito como está en la base: cuánto se cobró (o retuvo), cuánto se devolvió y lo que de la devolución no está hecho (en camino o
  // que no salió: cobros › devolucionesDe). La pantalla nunca dice «Te devolvemos» sin mirar.
  cobro: number; devuelto: number; devolucion: { camino: number; fallida: number }; banco: { abierta: boolean; devolvio: number } /* S-98 · la disputa del depósito: abierta, o lo que el banco ya devolvió */;
  // 22 dic (salidas) · Qué pasa si cancela AHORA (se lee antes de tocar), «No llegó» a domicilio, si se cerró sin marcar y la visita del plan que repone a esta.
  cancelar: Salida; noLlego: { puede: boolean; desde: string } | null; sinMarcar: boolean; hablada: boolean /* se cerró después de hablarse (la Ayuda o el equipo) */; vuelve: boolean /* sin marcar y su depósito ya está mandado a volver */; pregunta: Pregunta | null; /* KC · «¿Se hizo tu cita?» */ cierre: Cierre; repuesta: string | null; repuestaDia: string | null; repone: string | null; planCuenta: boolean; planQuitada: "vuelve" | "no" | null;
  svcId: string | null; optIdx: string; addIds: string[]; mid: string | null; late: number | null; perdio: boolean; cxRazon: string | null; mins: number;
  alt: { ymd: string; i: number; m: number; hasta: Limite | null } | null; chg: { ymd: string; i: number; m: number; hasta: Limite | null; con: string | null; nota: boolean } | null; resena: boolean; cxh: number; tol: number;
  plazo: PlazoCita | null; // 23 dic · la solicitud sin contestar: hasta cuándo contesta el negocio, si está abierto ahora y cuánto le queda abierto (lib/plazo-negocio.ts); null = no espera al negocio
  ayuda: { n: string; st: "open" | "answered" | "escalated" | "resolved" } | null; noshow: boolean; falto: Falto | null; // S-104 · marcada «No llegó»: hasta cuándo puede decir «Sí fui» y si su depósito está detenido
  pedirAyuda: PedirAyuda; // 23 dic · la Ayuda con la cita abierta (lib/ayuda-etapa.ts): si ya se puede, por qué, y desde qué hora se abre «No me atendieron»
  motivoNeg: string | null; // 23 dic · por qué la canceló el negocio (cxRazon 'negocio'), con sus palabras
  // 21 dic (Auto D-3, cambio 4) · La hora de cada paso (solo `paso` y la hora, de una lista blanca de eventos: nunca la nota ni quién lo hizo) y «Listo aprox.» si el taller lo puso.
  esperaEst: import("./silencio-texto").EsperaEstimado | null; // 24 dic · el estimado o «Algo más» que espera tu respuesta: hasta cuándo (lib/estimado-silencio.ts)
  parar: boolean; // 24 dic · el negocio pidió parar y decide el equipo: por ahora no hay nada que contestar
  ausencia: { motivo: Bi; nota: string; foto: string | null } | null; // 24 dic · el negocio no pudo entrar aunque avisaste que no estarías; hasta cuándo contestas lo dice `falto`
  prog: ProgresoPaso[]; eta: { hora: string; dia: Bi | null } | null;
  // Auto y Hogar (4b–4c): el rubro, el paso en curso y el vehículo o la casa.
  rubro: "auto" | "hogar" | null; paso: string | null; veh: string | null; casa: string | null; w: string | null; win: number | null;
  // Auto C1 · A domicilio: dónde está el carro (lo suyo, completo, por lib/lugar-auto.ts lugarMio).
  dom: boolean; lugar: Lugar | null;
  // 22 dic · Por qué esta cita de Auto o Hogar no cambia de hora desde la app (null = sí cambia, si no ha empezado) y el plan mensual del que sale.
  noCambia: NoCambia | null; plan: string | null;
  // B3 · las respuestas a las preguntas del servicio, «va por seguro» (null = no se preguntó) y la placa y el VIN que se copiaron al reservar (solo si el perfil los pide).
  respuestas: Array<import("./catalogo-sub").Respuesta>; seguro: boolean | null; placa: string | null; vin: string | null;
  // 4d: el estimado, «algo más» y el dinero (lo calcula el servidor).
  est: EstadoEstimado | null; garantia: string | null;
  enPersona: import("./pago-local").EnPersona | null; // 22 dic (D5) · ya cerrada: lo que se le paga al negocio en persona y cómo dijo que le pagaron (null = no aplica)
  cant: import("./oficios-texto").CantMedida; // Cierre de Auto (CT) · cuántas unidades (por goma, sensor o eje); sin unidad o de antes, 1
  pre: { num: string; lo: number; hi: number; visita?: number } | null; // 4e: el pre-estimado o presupuesto con que reservó (visita · H-2: lo que cuesta la visita de ese presupuesto)
  cotizado: { lo: number; hi: number } | null; // 23 dic · lo que le cotizaron, con sus extras: es lo que se dice mientras el negocio no manda el estimado ni la cierra (una visita para verlo cuesta lo suyo)
  // Doctores (4j): el seguro copiado a la cita, si lo aceptan, el precio en la consulta, para quién y si es por video.
  pro: ({ modo: string; precio: Bi; legal: boolean; gov: number; /* lleva tarifa del gobierno, se sepa cuánto o no */ gx: boolean; honorario: number } & import("./total-escrito").VistaPro) | null; // Profesionales (4l): la consulta y el total por escrito
  salud: { seguro: Bi; acepta: boolean; ninguno: boolean; precio: Bi; para: "yo" | "hijo" | "otro" | null | "mascota"; tele: boolean; seg: boolean; segHasta: string | null; segH: number; sinSeg: number; sinid: boolean; sin: boolean; esc: boolean; trae: string[]; ses: import("./salud-sesiones").Sesion | null; volver: import("./salud-proxima-comun").ProximaCliente | null; parada: { activo: boolean; otros: Array<import("./salud-parada").OtroConsultorio> } | null } | null;
};
/* S-107 · Lo que quedó escrito al reservar (valeCita) es lo que se dice: el total y, si es un rango, su tope. Una cita de antes que guardó otro precio no dice que eso le cotizaron. */
const cotizadoDe = (d: { pre?: { lo?: number; visita?: number } | null; k?: string; opts?: { p?: number }[]; adds?: { cents?: number }[] }, total: number) => {
  if (!d.pre || d.pre.visita != null || seDescuenta(String(d.k))) return null;
  const x = Number(d.pre.lo) + (d.adds ?? []).reduce((t, a) => t + (Number(a.cents) || 0), 0), op = (d.opts ?? []).reduce((t, o) => t + (Number(o.p) || 0), 0);
  return total === x || total === x + op ? { lo: total, hi: precioDe(d).hasta ?? total } : null; };
/* Lo elegido, para «Reservar otra vez» y «Cambiar». Viaja por posición: en Auto y Hogar, si el negocio cambió las opciones y en ese lugar hay otra (o ninguna), no se manda y la persona elige
   de nuevo en la hoja del servicio (H-2, pieza 4). */
async function eleccionVigente(det: Record<string, unknown>): Promise<string> {
  const d = det as { sel?: Record<string, number>; svcId?: string; rubro?: string; opts?: { g: Bi; o: Bi }[] }, L = Object.entries(d.sel ?? {}), t = L.map(([g, k]) => `${g}-${k}`).join(",");
  if (!L.length || !d.rubro || !/^\d{1,18}$/.test(String(d.svcId))) return t;
  const G = (await db().query<{ o: OpcionPub[] | null }>(`select i.svc_opts as o from items i where i.id = $1::bigint and ${CONTROL_OK("i")}`, [d.svcId])).rows[0]?.o ?? [];
  return L.length === G.length && L.every(([g, k], i) => { const x = G[Number(g)], y = d.opts?.[i]; return !!x && !!y && x.t.es === y.g.es && x.o[k]?.n.es === y.o.es; }) ? t : "";
}
/* Lo que dijo el negocio al no poder entrar; la foto, por su ruta con permiso. */
export function ausenciaDe(det: Record<string, unknown>): CitaVista["ausencia"] {
  const a = det?.ausencia as { motivo?: string; nota?: string; foto?: string } | undefined;
  return a && esMotivoEntrar(a.motivo) ? { motivo: MOTIVOS_ENTRAR[a.motivo], nota: a.nota ?? "", foto: a.foto ? `/api/medios/privada/${a.foto}` : null } : null;
}
export async function citaVista(userId: string, numero: string): Promise<CitaVista | null> {
  if (!/^C-\d{1,10}$/.test(numero)) return null;
  const r = (await qAcceso<{
    numero: string; status: string; biz: string; nombre: string; direccion: string | null; alConfirmar: boolean; telefono: string | null; foto: string | null; model: CitasPublica["model"]; subs: string[];
    con: string | null; silla: number | null; cfoto: string | null; det: Record<string, unknown>; mid: string | null; razon: string | null; mins: number; resena: boolean;
    alt: { ymd: string; m: number } | null; alt_hasta: Limite | null; chg: { ymd: string; m: number; nota?: boolean } | null; chg_hasta: Limite | null; chg_con: string | null; ymd: string; hm: string; hoy: string; dur: number; total: number; dep: number; nota: string | null;
    enviada: string; contestada: string | null; cancelada: string | null; cxh: number; tol: number; brand: string | null; l4: string | null; pago: string | null; pfallo: string | null; cobro: number | null; devuelto: number | null; disputa: boolean; del_banco: number; auto: boolean; resp: number; exp: number; cx: string | null; fotos: string[];
    ayuda: { n: string; st: "open" | "answered" | "escalated" | "resolved" } | null; noshow: boolean; falto: Falto | null; paso: string | null; oid: string; warr: { m: number | null; mi: number | null } | null; seg_hasta: string | null;
    answers: Array<import("./catalogo-sub").Respuesta> | null; placa: string | null; vin: string | null;
    fin: number; nl_min: number; nl_h: string; ido: boolean; cierre: Cierre; conf_tarde: boolean; ay_momento: PedirAyuda["momento"]; ay_desde: string | null; ay_nadie: PedirAyuda["nadie"];
    eta_h: string | null; eta_ymd: string | null; eta_es: string | null; eta_en: string | null; lp: import("./pago-local").ComoPago | null; lp_at: string | null; lp_falta: number | null; dos: boolean; flota: boolean; rep_dia: string | null; ee: import("./silencio-texto").EsperaEstimado | null;
  } & FilaPregunta>({ usuario: userId }, 
    `select o.number as numero, o.status, b.id as biz, b.name as nombre, case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end as direccion, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", b.phone as telefono, ${LOGO_NEG("b")} as foto, b.svc_model as model, ${SUBS_A_LA_VISTA("b")} as subs,
            m.display_name as con, case when b.svc_model = 'chair' then m.chair_seat end as silla, ${FOTO_PERSONA("m")} as cfoto, o.details as det, o.member_id::text as mid, o.cancel_reason as razon,
            floor(extract(epoch from o.scheduled_at - now()) / 60)::int as mins, ${SALIDA_SQL}, ${PREGUNTA_SQL}, ${REVISA_EQUIPO} as sm_dec, ${PEDIR_AYUDA_SQL}, ${CIERRE_SQL}, ${ESPERA_EST_SQL("c.timezone")} as ee,
            exists (select 1 from reviews r where r.user_id = o.user_id and r.business_id = o.business_id and r.status <> 'removed') as resena,
            (select (x.scheduled_at at time zone c.timezone)::date::text from operations x where x.number = o.details->>'repuesta') as rep_dia,
            (select p.proposed from change_proposals p where p.operation_id = o.id and p.side = 'business' and p.status = 'open' order by p.id desc limit 1) as alt,
            (select ${LIMITE_SQL("p.respond_by", "c.timezone")} from change_proposals p where p.operation_id = o.id and p.side = 'business' and p.status = 'open' order by p.id desc limit 1) as alt_hasta,
            (select p.proposed from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open' order by p.id desc limit 1) as chg,
            (select ${LIMITE_SQL("p.respond_by", "c.timezone")} from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open' order by p.id desc limit 1) as chg_hasta,
            (select z.display_name from change_proposals p join business_members z on z.id = uuid_o_nulo(p.proposed->>'member') and z.business_id = o.business_id and z.id is distinct from o.member_id where p.operation_id = o.id and p.side = 'customer' and p.status = 'open' order by p.id desc limit 1) as chg_con,
            (o.scheduled_at at time zone c.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone c.timezone, 'HH24:MI') as hm, (now() at time zone c.timezone)::date::text as hoy,
            o.local_paid as lp, to_char(o.local_paid_at at time zone c.timezone, 'FMDD/FMMM') as lp_at, cita_por_pagar(o.id) as lp_falta,
            coalesce(o.duration_min, 30) as dur, o.total_cents as total, o.deposit_cents as dep, o.customer_note as nota,
            to_char(o.sent_at at time zone c.timezone, 'HH24:MI') as enviada, to_char(coalesce(o.answered_at, o.confirmed_at) at time zone c.timezone, 'HH24:MI') as contestada, to_char(o.cancelled_at at time zone c.timezone, 'HH24:MI') as cancelada,
            p.card_brand as brand, p.card_last4 as l4, p.status as pago, p.failure_code as pfallo, coalesce(nullif(p.amount_cents, 0), p.held_cents) as cobro, p.refunded_cents as devuelto, coalesce(cobro_en_disputa(p.id), false) as disputa, coalesce(cobro_al_banco(p.id), 0) as del_banco,
            coalesce(case when b.svc_model = 'chair' then m.chair_auto end, bp.auto_approve, false) as auto,
            coalesce(case when b.svc_model = 'chair' then m.chair_response_min end, bp.response_min, 30) as resp, coalesce(bp.expires_h, 2) as exp, o.cancelled_by as cx, coalesce(bp.cancel_free_h, 2) as cxh, coalesce(bp.tolerance_min, 15) as tol,
            array(select x.url from media x where x.owner_kind = 'appointment' and x.owner_id = o.id::text and x.status = 'visible' order by x.sort) as fotos,
            (select jsonb_build_object('n', h.number, 'st', h.status) from help_requests h where h.operation_id = o.id) as ayuda, coalesce(o.status_detail = 'noshow', false) as noshow, ${FALTO_SQL} as falto, o.status_detail as paso, o.id::text as oid,
            to_char(o.ready_at at time zone c.timezone, 'FMHH12:MI AM') as eta_h, (o.ready_at at time zone c.timezone)::date::text as eta_ymd, to_char(o.ready_at at time zone c.timezone, 'FMDD/FMMM') as eta_es, to_char(o.ready_at at time zone c.timezone, 'FMMM/FMDD') as eta_en,
            coalesce((select jsonb_build_object('m', w.months, 'mi', 0) from operation_warranties w where w.operation_id = o.id),
              (select jsonb_build_object('m', t.warranty_months, 'mi', t.warranty_miles) from trade_settings t where t.business_id = o.business_id)) as warr, -- HGR-5 · manda la copia que guardó la cita (0831); sin ella, la del taller
            to_char(o.respond_by at time zone c.timezone, 'FMHH12:MI AM') as seg_hasta, o.customer_answers as answers, o.customer_plate as placa, o.customer_vin as vin,
            exists (select 1 from service_requests q where q.number = o.details #>> '{pre,num}' and q.user_id = o.user_id and q.mode = 'tr') as dos, exists (select 1 from service_requests q where q.number = o.details #>> '{pre,num}' and q.user_id = o.user_id and q.form ? 'flota') as flota
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id left join business_members m on m.id = o.member_id
       left join booking_policies bp on bp.business_id = o.business_id left join payments p on p.operation_id = o.id and p.kind = 'deposit'
      where o.number = $1 and o.user_id = $2 and o.kind = 'appointment'`, [numero, userId])).rows[0];
  if (!r) return null;
  const ST: Record<string, CitaVista["st"]> = { pending: "pend", change_proposed: "alt", confirmed: "ok", declined: "no", expired: "exp", cancelled: "cx", done: "done" };
  const d = r.det as { svc?: Bi; svcId?: string; sel?: Record<string, number>; opts?: CitaVista["opts"]; adds?: { id?: string; name: Bi; cents: number }[]; para?: CitaVista["para"]; nombre?: string | null; edad?: string | null; late?: number; desde?: boolean; perdio?: boolean };
  const nino = d.para === "kid" ? await (await import("./ninos-privado")).leerNino(r.oid, { usuario: userId }) : null; // Ni-1
  const idx = (ymd: string) => Math.round((Date.parse(ymd) - Date.parse(r.hoy)) / 864e5);
  const BR: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", mc: "Mastercard", amex: "Amex", discover: "Discover", disc: "Discover" };
  const barberia = (r.subs ?? []).includes("NEG-BELL-01");
  const est = ["auto", "hogar"].includes(String((r.det as { rubro?: string }).rubro)) ? await txAcceso({ usuario: userId }, (c) => estadoEstimado(c, r.oid)) : null;
  const S = { status: r.status, detail: r.paso, det: r.det, mins_to: r.mins, cxh: r.cxh, conf_tarde: r.conf_tarde, fin: r.fin, nl_min: r.nl_min, nl_h: r.nl_h, ido: r.ido, dep: r.dep, pay: r.pago, amount: r.cobro, refunded: r.devuelto };
  return {
    cancelar: alCancelar(S), noLlego: noLlegoVista(S), sinMarcar: r.status === "expired" && r.paso === "sinmarcar", hablada: r.sm_hab, vuelve: r.sm_dev, pregunta: preguntaVista(r), cierre: r.cierre, repuesta: (r.det as { repuesta?: string }).repuesta ?? null, repuestaDia: r.rep_dia,
    repone: (r.det as { repone?: string }).repone ?? null, planCuenta: (r.det as { cuenta?: boolean }).cuenta === true, planQuitada: !(r.det as { repuestaQuitada?: string }).repuestaQuitada ? null : (r.det as { repuestaVuelve?: boolean }).repuestaVuelve ? "vuelve" : "no",
    numero: r.numero, st: ST[r.status] ?? "pend", // 24 dic · Si van a la casa del cliente, la dirección del negocio no sale: ni la ve ni la necesita.
    negocio: { id: r.biz, nombre: r.nombre, direccion: vaAlCliente(r.det) ? null : r.direccion, alConfirmar: !vaAlCliente(r.det) && r.alConfirmar, telefono: r.telefono, foto: r.foto }, model: r.model,
    con: r.con ? { nombre: r.con, corto: r.con.split(" ")[0] ?? r.con, silla: r.silla, foto: r.cfoto } : null, silla: barberia ? { es: "Silla", en: "Chair" } : { es: "Estación", en: "Station" },
    svc: d.svc ?? { es: "", en: "" }, opts: d.opts ?? [], adds: d.adds ?? [], ymd: r.ymd, i: Math.round((Date.parse(r.ymd) - Date.parse(r.hoy)) / 864e5), m: hm2m(r.hm), dur: r.dur,
    gratis: (d as { gratis?: boolean }).gratis === true, garantiaSinCargo: !!(r.det as { warr?: string }).warr, ...precioVivo(r.total, r.det, est, r.status === "done"), precioPuesto: d.desde === false && !(r.det as { rubro?: string }).rubro, dep: r.dep, para: d.para ?? "me", purga: nino ? (await valores("ninos_purga_dias")).ninos_purga_dias : null, nombre: nino?.nombre ?? d.nombre ?? null, edad: nino?.rango ?? d.edad ?? null, nota: nino?.nota ?? r.nota, fotos: r.fotos ?? [], auto: r.auto, resp: r.resp, exp: r.exp,
    enviada: hm2m(r.enviada), contestada: r.contestada ? hm2m(r.contestada) : null, cancelada: r.cancelada ? hm2m(r.cancelada) : null, tarjeta: r.brand && r.l4 ? `${BR[r.brand] ?? r.brand} ·· ${r.l4}` : null, pago: pagoDicho(r.status, r.pago, r.pfallo), cxPor: r.cx,
    cobro: r.cobro ?? r.dep, devuelto: r.devuelto ?? 0, devolucion: r.pago ? await devolucionesDe(r.oid) : { camino: 0, fallida: 0 }, banco: { abierta: r.disputa, devolvio: r.del_banco },
    svcId: d.svcId ?? null, optIdx: await eleccionVigente(r.det), addIds: (d.adds ?? []).map((a) => a.id).filter((x): x is string => !!x), mid: r.mid,
    late: d.late ?? null, perdio: !!d.perdio, cxRazon: r.razon, mins: r.mins, resena: r.resena, cxh: r.cxh, tol: r.tol,
    alt: r.alt ? { ymd: r.alt.ymd, i: idx(r.alt.ymd), m: r.alt.m, hasta: r.alt_hasta } : null, chg: r.chg ? { ymd: r.chg.ymd, i: idx(r.chg.ymd), m: r.chg.m, hasta: r.chg_hasta, con: r.chg_con?.split(" ")[0] ?? null, nota: r.chg.nota === true } : null, plazo: r.status === "pending" && r.paso !== "seg" ? await plazoDeSolicitud(r.oid) : null,
    ayuda: r.ayuda, noshow: r.noshow, falto: r.falto, pedirAyuda: pedirAyuda(r), motivoNeg: r.razon === "negocio" ? (r.det as { motivoNeg?: string }).motivoNeg ?? null : null,
    esperaEst: r.ee, parar: r.sm_eq && !!(r.det as { sm?: { pide?: string } }).sm?.pide, ausencia: ausenciaDe(r.det),
    prog: (r.det as { rubro?: string }).rubro === "auto" ? await progresoCita(userId, numero) : [],
    eta: r.eta_h && ["in", "est", "work", "xtra"].includes(r.paso ?? "") && r.status === "confirmed" ? { hora: r.eta_h, dia: r.eta_ymd === r.hoy ? null : { es: r.eta_es ?? "", en: r.eta_en ?? "" } } : null,
    rubro: ((r.det as { rubro?: string }).rubro === "auto" || (r.det as { rubro?: string }).rubro === "hogar" ? (r.det as { rubro: "auto" | "hogar" }).rubro : null), paso: r.paso, veh: (r.det as { veh?: { t: string } }).veh?.t ?? null, casa: (r.det as { casa?: { dir: string } }).casa?.dir ?? null,
    w: (r.det as { w?: string }).w ?? null, win: (r.det as { win?: number }).win ?? null,
    noCambia: ["auto", "hogar"].includes(String((r.det as { rubro?: string }).rubro)) ? noCambia(r.det, r) : null, plan: (r.det as { plan?: string }).plan ?? null,
    dom: (r.det as { dom?: boolean }).dom === true, lugar: (r.det as { dom?: boolean }).dom === true ? await lugarMio(db(), userId, { opId: r.oid }) : null,
    respuestas: nino?.resp ?? r.answers ?? [], seguro: typeof (r.det as { seguro?: unknown }).seguro === "boolean" ? (r.det as { seguro: boolean }).seguro : null, placa: r.placa, vin: r.vin,
    est,
    enPersona: r.lp_falta != null && !["salud", "pro"].includes(String((r.det as { rubro?: string }).rubro)) ? { falta: r.lp_falta, como: r.lp, cuando: r.lp_at } : null,
    garantia: r.warr?.m ? `${r.warr.m}|${r.warr.mi ?? 0}` : null, cant: cantidadMedidaDe(r.det),
    pre: (r.det as { pre?: { num: string; lo: number; hi: number } }).pre ?? null,
    cotizado: cotizadoDe(r.det as Parameters<typeof cotizadoDe>[0], r.total),
    pro: (r.det as { rubro?: string }).rubro === "pro" ? await (async () => { const z = r.det as { modo?: string; precio?: Bi; legal?: boolean; gov?: number; gx?: boolean; honorario?: number }; const { vistaPro } = await import("./total-escrito"); return { modo: z.modo ?? "oficina", precio: z.precio ?? { es: "", en: "" }, legal: !!z.legal, gov: Number(z.gov ?? 0), gx: z.gx === true || Number(z.gov ?? 0) > 0, honorario: Number(z.honorario ?? 0), ...(await vistaPro({ usuario: userId }, r.oid)) }; })() : null,
    salud: (r.det as { rubro?: string }).rubro === "salud" ? await (async () => {
      const z = r.det as { seguro?: { kind?: string; acepta?: boolean; nombre?: Bi }; precio?: Bi; para?: "yo" | "hijo" | "otro" | "mascota"; tele?: boolean; sinSeg?: number | null; sinid?: boolean; esc?: boolean; gratis?: boolean };
      const S = await import("./salud-sesiones"), ses = await S.sesionDe({ userId, negocio: r.biz, numero: r.numero, det: r.det }); // DO-7 · qué sesión del paquete es
      return { seguro: z.seguro?.nombre ?? { es: "", en: "" }, acepta: !!z.seguro?.acepta, ninguno: z.seguro?.kind === "none", precio: S.precioDeSesion(z.precio ?? { es: "", en: "" }, ses, !z.seguro?.acepta && !z.gratis), para: z.para ?? null, tele: !!z.tele,
        seg: r.paso === "seg", segHasta: r.paso === "seg" ? r.seg_hasta : null, sinSeg: Number(z.sinSeg ?? 0), sinid: !!z.sinid, esc: z.esc === true,
        sin: r.paso === "seg" && !!(await db().query(`select 1 from health_settings where business_id = $1 and uninsured`, [r.biz])).rowCount, // ¿puede seguir sin seguro?
        volver: r.status === "done" && !r.noshow ? await (await import("./salud-proxima")).proximaDe(userId, r.numero) : null, // DO-3 · cuándo volver
        // DO-3 · Qué traer: del servicio, y solo mientras la cita está por venir.
        trae: ["pending", "confirmed", "change_proposed"].includes(r.status) ? await (await import("./salud-publico")).traeDe(r.biz, String((r.det as { svcId?: string }).svcId ?? "")) : [],
        ses,
        parada: r.razon === "consultorio_parado" ? await (await import("./salud-parada")).trasLaParada(r.biz, (r.det as { seguro?: { kind?: string; insurer?: string | null } }).seguro ?? null) : null, // DO-3 · su consultorio no puede atender: otros cerca
        segH: await valor("sp_seguro_guardar_h") }; // 9n-5 · cuánto se guarda la hora (Configuración)
    })() : null,
  };
}

/* La página de una silla (3d): la persona de esa silla en un local que renta sillas, si sale en la página. */
export async function sillaPublica(negocio: string, n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 30) return null;
  const r = (await db().query<{ id: string; nombre: string; foto: string | null; silla: number; since: number | null; bio: Bi | null; kind: string; negocio: string; logo: string | null; direccion: string | null; alConfirmar: boolean; subs: string[] }>(
    `select m.id::text, m.display_name as nombre, m.photo_url as foto, m.chair_seat as silla, m.since_year as since, m.bio, m.kind,
            b.name as negocio, b.logo_url as logo, case when b.works_from_home then null else b.address end as direccion, ${SUBS_A_LA_VISTA("b")} as subs
       from business_members m join businesses b on b.id = m.business_id
      where m.business_id = $1 and m.chair_seat = $2 and m.status = 'active' and m.show_on_page and m.hidden_by_admin is null and m.leaving is null and b.svc_model = 'chair' and b.status = 'active'`, [negocio, n])).rows[0];
  if (!r) return null;
  const barberia = (r.subs ?? []).includes("NEG-BELL-01");
  return { ...r, oficio: barberia ? { es: "Barbero", en: "Barber" } : { es: "Estilista", en: "Stylist" }, puesto: barberia ? { es: "Silla", en: "Chair" } : { es: "Estación", en: "Station" } };
}
