import "server-only";
import { yaEraDeOtro } from "./de-quien";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import type { VarsNegocio } from "./aviso-dinero";
import { cfgSql } from "./config";
import { AYUDA_HORAS_AHORA, LIMITE_SQL, plazoVisita, venceTxt } from "./plazo-negocio";
import { limiteAviso, type Limite } from "./plazo-txt";
import { formaAbierta, formaExigir } from "./formas-lugar";
import { FORMA_CERRADA } from "./formas-lugar-comun";
import { FOTO_NEG } from "./foto-se-ve";
import { puedeEmpezarNuevo, sinParte, textoParte, textoParteFuera } from "./partes-vivas";
import type { Pool, PoolClient } from "pg";
import { cifrar, descifrar } from "./cifrado";
import { TIPO_SQL } from "./tipo-negocio";
import { db, tx } from "./db";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { soloLectura } from "./vista-equipo";
import { esOferta, kindAutosDe, lineaAutos, type Bhph, type Pago, type Puerta, type Titulo } from "./autos-comun";
import { kindInmDe, lineaInm, soloZona, type KindProp } from "./inmuebles-comun";
import { usdI } from "./inscripciones-comun";
import { VE_TELEFONO } from "./ve-telefono";
import { CON_CUPO, MOTIVO_INM, NUM_P, QUE, TEL, cuandoVis, horaVis, noCircula, slotDe, soloLlamada, taparNumeros, vistoDe, type Bi, motivoInm, type HoraVis, type MotivoInm, type QueVis, type RubroVis, type TradeIn } from "./visitas-inm-comun";
import { ANUNCIO_OK, CONTROL_OK, DE_LA_OPERACION, MAYORES_O_SUYA, SUBS_A_LA_VISTA } from "./visible-publico";

/* Pedir visita, prueba de manejo, cita, precalificación u oferta (Fase 4 · 4ie · fase4-iglesias-inmuebles-autos.md §2 «0094», §3 y §4ie).
   (lib/visitas.ts ya es el Booking de Auto y Hogar: esto es otra cosa.)
   - Una visita es una operación `visit` (D-8101…). Lo que importa se COPIA al enviar (renta, depósito y lo de mudarse; precio, total en la
     puerta, cargo del dealer y el pago de ejemplo con tasa, meses y enganche; título y millas): cambiar la herramienta no cambia una visita viva.
   - CERO DINERO: ni por ver, ni por la prueba, ni por apartar; ningún pago ni retención (guardián sinDineroEnVisitas).
   - La HORA: un grupo de un día (class_groups 'visita' por propiedad o 'prueba' por negocio) se toma con el candado `ver:{grupo}` y la
     base no deja pasarse; la cita, la precalificación y la oferta son una hora del horario del negocio (sin cupo: el negocio confirma).
   - RESPONDER: 4 horas hábiles (del horario del negocio) y nunca después de la hora − 1 h (§6 #3). Sin respuesta → SIN RESPUESTA.
   - OTRA HORA (CIT-3, 24 dic): en una solicitud, la hora pedida se suelta y la propuesta queda tomada. En una CONFIRMADA (proponerVisita) la visita sigue a su hora y la
     propuesta toma además su cupo mientras vive (details.alt_group_id); al aceptarla se suelta el de antes, y al rechazarla, retirarla o vencer, solo el propuesto.
     Qué cupos tiene una visita lo dice SOLO grupoVivo. Prueba: pruebas/e2e/visita-negocio-salidas.cjs.
   - CAMBIAR HORA (AUT-53, 24 dic; cambiarHoraVisita): la persona pasa su solicitud o su visita confirmada a otra hora. Es la misma operación; toma el cupo nuevo y suelta el de antes en un
     solo paso, y si el nuevo ya no está libre no cambia nada. Aquí todo lo confirma el negocio a mano, así que queda como solicitud pendiente. Prueba: pruebas/e2e/visita-cambiar-hora.cjs.
   - DATOS: la nota se filtra (seguro social, ITIN, tarjetas y cuentas tapados) antes de guardar; nunca se pide licencia (solo «la tengo
     vigente»), ni seguro social, ni ingresos, ni crédito (guardián sinDatosDeCredito). La dirección del cliente (prueba en casa) va cifrada
     en op_private ('casa') y el dealer la ve solo confirmada, con auditoría de cada vista.
   - DIRECCIÓN EXACTA: ÚNICO archivo (con lib/inmuebles.ts) que lee la calle exacta de una propiedad (guardián direccionAlConfirmar), y solo para
     la persona con la visita CONFIRMADA o pasada. Antes, la zona (ciudad y código postal).
   - Se rentó o se vendió: retirarAnuncio cancela las vivas sin culpa (en la misma transacción) y avisarRetiradas avisa después. */
type Q = Pool | PoolClient;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/, YMD = /^\d{4}-\d{2}-\d{2}$/;
const VIVAS = ["pending", "change_proposed", "confirmed"];
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; hora?: true; precio?: true };
const no = (es: string, en: string, extra?: { hora?: true; precio?: true }) => ({ ok: false as const, msg: { es, en }, ...extra });
const limpio = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "");

/* ── El negocio ── */
type Ctx = { id: string; name: string; cat: string; city: string; ciudad: string; tz: string; plan: string; off: Record<string, unknown>; address: string | null; casaNeg: boolean; phone: string | null;
  foto: string | null; hoy: string; mes: string; subs: string[]; tipo: string | null; ovInm: string | null; ovAutos: string | null; homeTest: boolean; trade: boolean; usados: number; cap: number };
async function contexto(c: Q, negocio: string): Promise<(Ctx & { rubro: RubroVis }) | null> {
  const x = (await c.query<Ctx>(
    `select b.id, b.name, b.category_id as cat, b.city_id as city, ci.name as ciudad, ci.timezone as tz, coalesce(st.plan, 'free') as plan, coalesce(b.modules_off, '{}'::jsonb) as off,
            b.address, b.works_from_home as "casaNeg", b.phone, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            (now() at time zone ci.timezone)::date::text as hoy, to_char(now() at time zone ci.timezone, 'YYYY-MM') as mes,
            ${TIPO_SQL()} as tipo, coalesce((select array_agg(sc.name->>'es' order by array_position(${SUBS_A_LA_VISTA("b")}, sc.id)) from subcategorias_vivas sc where sc.id = any(${SUBS_A_LA_VISTA("b")})), '{}') as subs,
            (select s.kind_override from inm_settings s where s.business_id = b.id) as "ovInm", (select s.kind_override from dealer_settings s where s.business_id = b.id) as "ovAutos",
            coalesce((select s.home_test from dealer_settings s where s.business_id = b.id), false) as "homeTest", coalesce((select s.trade from dealer_settings s where s.business_id = b.id), false) as trade,
            (select count(*)::int from operations o where o.business_id = b.id and o.kind <> 'table' and o.free_quota_month = to_char(now() at time zone ci.timezone, 'YYYY-MM')) as usados,
            cfg_int('free_ops_cap') as cap
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id
      where b.id = $1 and b.status = 'active' and b.category_id in ('NEG-INMUEBLE', 'NEG-DEALER')`, [negocio])).rows[0];
  if (!x) return null;
  return { ...x, rubro: x.cat === "NEG-DEALER" ? "dealer" : "inm" };
}

/* ── Lo que se pide: una propiedad, un carro o un servicio (con su copia) ── */
export type CopiaVis = {
  rent: number | null; dep: number; appFee: number; fees: { label: Bi; cents: number }[]; moveIn: number | null; price: number | null; cuota: number | null; downPct: number | null;
  puerta: Puerta | null; est: Pago | null; bhph: Bhph | null; titulo: Titulo | null; miles: number | null; year: number | null; svcCents: number | null;
};
export type ItemVis = { id: string; que: QueVis; name: Bi; foto: string | null; kind: string | null; sub: Bi; copia: CopiaVis; papers: Bi | null; ssnReq: boolean | null; soloZona: boolean; zip: string | null; groupItem: boolean; gratis?: boolean; apartado?: boolean };
const COPIA0: CopiaVis = { rent: null, dep: 0, appFee: 0, fees: [], moveIn: null, price: null, cuota: null, downPct: null, puerta: null, est: null, bhph: null, titulo: null, miles: null, year: null, svcCents: null };
/* C-0a · `op`: la solicitud ya hecha a la que el negocio le propone un cambio; su artículo se lee aunque hoy su control no lo deje salir (DE_LA_OPERACION). */
async function itemDe(c: Q, x: Ctx & { rubro: RubroVis }, itemId: string, op: string | null = null): Promise<ItemVis | null> {
  if (!ID.test(itemId)) return null;
  if (x.rubro === "inm") {
    // La propiedad: NUNCA la dirección exacta aquí (esto alimenta la pantalla pública de pedir).
    const p = (await c.query<{ id: string; name: Bi; foto: string | null; kind: KindProp; deal: string; rent: number | null; price: number | null; dep: number; fee: number; fees: { label: Bi; cents: number }[];
      moveIn: number | null; cuota: number | null; pct: number | null; papers: Bi | null; pide: boolean; zip: string | null; zona: boolean; beds: number | null; baths: number | null }>(
      `select i.id::text, i.name, i.photos[1] as foto, pl.kind, i.svc_kind as deal, pl.rent_cents as rent, pl.price_cents as price, pl.deposit_cents as dep, pl.app_fee_cents as fee, pl.fees,
              pl.move_in_cents as "moveIn", pl.est_payment_cents as cuota, pl.est_down_pct::float as pct, pl.papers, pl.ssn_required as pide, pl.zip, not pl.addr_public as zona, pl.beds, pl.baths::float as baths
         from property_listings pl join items i on i.id = pl.item_id
        where pl.item_id = $2::bigint and pl.business_id = $1 and i.removed_at is null and i.status = 'live' and pl.status in ('available', 'pending') and (${ANUNCIO_OK("pl", "inm")} or $3::bigint is not null) and ${MAYORES_O_SUYA("pl", "i", "$3")} and (${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$3")})`, [x.id, itemId, op])).rows[0];
    if (p) {
      const cuartos = [p.beds != null ? (p.beds === 0 ? ["Estudio", "Studio"] : [`${p.beds} ${p.beds === 1 ? "recámara" : "recámaras"}`, `${p.beds} bed`]) : null, p.baths != null ? [`${String(p.baths).replace(".5", "½")} ${p.baths === 1 ? "baño" : "baños"}`, `${String(p.baths).replace(".5", "½")} bath`] : null].filter((z): z is string[] => !!z);
      return { id: p.id, que: "visita", name: p.name, foto: p.foto, kind: p.kind, sub: { es: cuartos.map((z) => z[0]).join(" · "), en: cuartos.map((z) => z[1]).join(" · ") },
        copia: { ...COPIA0, rent: p.deal === "renta" ? p.rent : null, dep: p.dep, appFee: p.fee, fees: p.fees ?? [], moveIn: p.moveIn, price: p.deal === "venta" ? p.price : null, cuota: p.cuota, downPct: p.pct },
        papers: p.papers, ssnReq: p.pide, soloZona: p.zona || soloZona(p.kind), zip: p.zip, groupItem: true };
    }
  } else {
    const v = (await c.query<{ id: string; name: Bi; foto: string | null; year: number; make: string; model: string; miles: number | null; title: Titulo; street: boolean; st: string; price: number; taxBp: number; tax: number; tags: number; fee: number; otd: number;
      ed: number | null; ea: number | null; em: number | null; ep: number | null; et: number | null; bd: number | null; bw: number | null; bk: number | null; bt: number | null; ba: number | null }>(
      `select i.id::text, i.name, i.photos[1] as foto, v.year, v.make, v.model, v.miles, v.title, v.street_legal as street, v.status as st, v.price_cents as price, v.tax_bp as "taxBp", v.tax_cents as tax, v.tags_cents as tags, v.doc_fee_cents as fee, v.otd_cents as otd,
              v.est_down_cents as ed, v.est_apr_bp as ea, v.est_months as em, v.est_payment_cents as ep, v.est_total_cents as et, v.bhph_down_cents as bd, v.bhph_week_cents as bw, v.bhph_weeks as bk, v.bhph_total_cents as bt, v.bhph_apr_bp as ba
         from vehicle_listings v join items i on i.id = v.item_id
        where v.item_id = $2::bigint and v.business_id = $1 and i.removed_at is null and i.status = 'live' and v.status in ('lot', 'pending') and (${ANUNCIO_OK("v", "auto")} or $3::bigint is not null) and (${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$3")})`, [x.id, itemId, op])).rows[0];
    if (v) {
      const fin = await formaAbierta("auto_financiamiento", x.id, c); // DI (0787) · donde está cerrado, la prueba de manejo se pide igual y no copia el pago
      const mi = v.miles != null ? v.miles.toLocaleString("en-US") : null;
      return { id: v.id, que: noCircula(v) ? "lote" : "prueba", apartado: v.st === "pending", name: v.name, foto: v.foto, kind: null,
        sub: { es: [String(v.year), mi ? `${mi} millas` : "", { limpio: "Título limpio", reconstruido: "Título reconstruido", salvage: "Título salvage" }[v.title]].filter(Boolean).join(" · "), en: [String(v.year), mi ? `${mi} miles` : "", { limpio: "Clean title", reconstruido: "Rebuilt title", salvage: "Salvage title" }[v.title]].filter(Boolean).join(" · ") },
        copia: { ...COPIA0, price: v.price, puerta: { price: v.price, taxBp: v.taxBp, tax: v.tax, tags: v.tags, fee: v.fee, otd: v.otd },
          est: fin && v.ep != null ? { down: v.ed!, aprBp: v.ea!, months: v.em!, pago: v.ep, total: v.et! } : null,
          bhph: fin && v.bt != null ? { down: v.bd!, week: v.bw!, weeks: v.bk!, months: Math.round((v.bk! * 12) / 52), total: v.bt, aprBp: v.ba! } : null, titulo: v.title, miles: v.miles, year: v.year },
        papers: null, ssnReq: null, soloZona: false, zip: null, groupItem: false };
    }
  }
  // Un servicio: precalificación, oferta en efectivo o cita (btnOf). Los que tienen precio (cotización) se piden llamando.
  const s = (await c.query<{ id: string; name: Bi; foto: string | null; cents: number; gratis: boolean }>(
    `select i.id::text, i.name, i.photos[1] as foto, i.price_cents as cents, i.is_free as gratis from items i
      where i.business_id = $1 and i.id = $2::bigint and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra and (${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$3")})
        and coalesce(i.svc_kind, '') not in ('renta', 'venta', 'auto')`, [x.id, itemId, op])).rows[0];
  if (!s) return null;
  const que = queServicio(x, s.cents, s.name);
  if (!que) return null;
  if (que === "oferta" && x.rubro === "dealer" && !op && !(await c.query<{ ok: boolean }>(`select anuncio_permitido($1, 'auto') as ok`, [x.id])).rows[0]!.ok) return null; // S-58 · comprar carros también pide la licencia
  if (que === "precal" && x.rubro === "dealer" && !op && !(await formaAbierta("auto_financiamiento", x.id, c))) return null;
  return { id: s.id, que, name: s.name, foto: s.foto, kind: null, sub: { es: s.cents ? `Precio total ${usdI(s.cents)}` : s.gratis ? "Gratis" : "Pregunta el precio", en: s.cents ? `Total price ${usdI(s.cents)}` : s.gratis ? "Free" : "Ask for the price" }, gratis: s.gratis,
    copia: { ...COPIA0, svcCents: s.cents }, papers: null, ssnReq: null, soloZona: false, zip: null, groupItem: false };
}
/* btnOf (inm L90, dealer L106): hipotecas → precalificación; compradores en efectivo (casas) y compra de carros → oferta; financiamiento →
   precalificación; lo demás gratis o de autos → cita. Un servicio de Bienes Raíces con precio (cotización) se pide llamando. */
function queServicio(x: Ctx & { rubro: RubroVis }, cents: number, name: Bi): QueVis | null {
  if (x.rubro === "inm") {
    const k = kindInmDe(x.tipo, x.ovInm);
    if (k === "hipo") return "precal";
    if (x.subs.includes("Compradores en efectivo")) return "oferta";
    return cents ? null : "cita";
  }
  const k = kindAutosDe(x.tipo, x.ovAutos);
  if (k === "mayor") return null;
  return k === "cash" && esOferta(name) ? "oferta" : k === "fin" ? "precal" : "cita";
}

/* ── Las horas que se pueden pedir ── */
async function horasDe(c: Q, x: Ctx, it: ItemVis, _quien: string | null): Promise<HoraVis[]> {
  const lote = it.que === "prueba" || it.que === "lote"; // las mismas horas del lote: con prueba o solo para verlo
  if (it.que === "visita" || lote) {
    const r = await c.query<{ id: string; dia: string; min: number; libres: number }>(
      `select g.id::text, g.starts_on::text as dia, g.start_min as min, greatest(0, g.seats_total - g.seats_outside - g.seats_booked)::int as libres
         from class_groups g
        where g.business_id = $1 and g.status = 'open' and g.purpose = $2 and ($2 = 'prueba' or g.item_id = $3::bigint) and ($2 = 'visita' or g.item_id is null or g.item_id = $3::bigint)
          and not negocio_dia_cerrado(g.business_id, g.starts_on) -- CIT-3 · un día cerrado entero no ofrece su cupo
          and g.starts_on between $4::date and $4::date + 13 and ((g.starts_on + make_interval(mins => g.start_min)) at time zone $5) > now() + interval '2 hours'
        order by g.starts_on, g.start_min limit 120`, [x.id, lote ? "prueba" : "visita", it.id, x.hoy, x.tz]);
    return r.rows;
  }
  // Cita, precalificación u oferta: una hora en punto del horario del negocio, 14 días adelante (sin cupo: el negocio confirma). Las horas de cada
  // fecha salen de negocio_rangos_dia (0164): día cerrado, temporada y día especial con horas propias.
  const r = await c.query<{ dia: string; min: number }>(
    `select d::date::text as dia, m::int as min
       from generate_series($2::date, $2::date + 13, interval '1 day') d
       cross join jsonb_array_elements(negocio_rangos_dia($1, d::date)) rg
       cross join lateral generate_series(split_part(rg->>0, ':', 1)::int * 60 + split_part(rg->>0, ':', 2)::int,
                   (case when rg->>1 in ('00:00', '24:00') then 1440 else split_part(rg->>1, ':', 1)::int * 60 + split_part(rg->>1, ':', 2)::int end) - 60, 60) m
      where ((d::date + make_interval(mins => m::int)) at time zone $3) > now() + interval '2 hours'
      order by 1, 2 limit 160`, [x.id, x.hoy, x.tz]);
  return r.rows.map((h) => ({ id: slotDe(h.dia, h.min), dia: h.dia, min: h.min, libres: null }));
}

/* Hasta cuándo responde el negocio: las horas hábiles de Configuración (vis_responder_h, 4 de fábrica) de su horario (sin horario: corridas) y nunca después de la hora − 1 h (§6 #3).
   23 dic · Con la cuenta común (lib/plazo-negocio.ts), que es la de aquí sin sus huecos: medianoche, «Cerrar por hoy» y el tramo de anoche. */
const plazo = async (c: Q, negocio: string, ini: string) =>
  plazoVisita(c, negocio, ini);

/* ── La pantalla de pedir (APP-NEG-EDU-INSCRIPCION con visit: Día y hora → Revisa y envía) ── */
export type BookingVis = {
  negocio: { id: string; nombre: string; foto: string | null; telefono: string | null; ciudad: string }; rubro: RubroVis; item: ItemVis; horas: HoraVis[]; casa: boolean; trade: boolean;
  linea: Bi; mia: string | null; tope: boolean; pausa: boolean; hoy: string;
};
export async function bookingVisita(negocio: string, itemId: string, userId: string | null): Promise<BookingVis | null> {
  const x = await contexto(db(), negocio);
  const it = x ? await itemDe(db(), x, itemId) : null;
  if (!x || !it) return null;
  const mia = userId ? (await db().query<{ n: string }>(`select number as n from operations where user_id = $1::uuid and kind = 'visit' and business_id = $2 and details->>'item_id' = $3 and status = any($4::text[]) order by id desc limit 1`, [userId, x.id, it.id, VIVAS])).rows[0]?.n ?? null : null;
  const kIn = x.rubro === "inm" ? kindInmDe(x.tipo, x.ovInm) : null, kAu = x.rubro === "dealer" ? kindAutosDe(x.tipo, x.ovAutos) : null;
  return {
    negocio: { id: x.id, nombre: x.name, foto: x.foto, telefono: x.phone, ciudad: x.ciudad }, rubro: x.rubro, item: it, horas: await horasDe(db(), x, it, userId),
    casa: it.que === "prueba" && x.homeTest, trade: (it.que === "prueba" || it.que === "lote") && x.trade, linea: kIn ? lineaInm(kIn, x.subs) : lineaAutos(kAu!, x.plan === "pro"), mia,
    tope: x.plan !== "pro" && x.usados >= x.cap, pausa: !!(x.off.svc || x.off.citas), hoy: x.hoy,
  };
}

/* ── Pedir ── */
export type VisIn = { item: string; hora: string; que?: string; visto?: string; nota?: string; sms?: boolean; licencia?: boolean; casa?: { calle: string; zip: string } | null; trade?: TradeIn | null; clave: string };
export async function pedirVisita(userId: string, negocio: string, f: VisIn, entorno: string): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.item)) || typeof f?.hora !== "string" || f.hora.length > 40) return no("Revisa tu solicitud y vuelve a intentarlo.", "Check your request and try again.");
  // La nota: se tapan seguro social, ITIN, tarjetas y cuentas ANTES de guardar; sin teléfonos (por seguridad, como en todas las notas).
  // Br-2 · En Bienes Raíces no hay nota libre: ahí caben hijos, país o voucher (vivienda justa). Lo que llegue no se guarda (abajo, con el negocio a la vista).
  const nota = taparNumeros(limpio(f.nota, 200)).texto;
  if (TEL.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const u = (await db().query<{ ok: boolean }>(`select phone_verified_at is not null and status = 'active' as ok from users where id = $1::uuid`, [userId])).rows[0];
  if (!u?.ok) return no("Verifica tu teléfono para pedir.", "Verify your phone to request.");
  const c = await db().connect();
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number }; }
    // Candados: la persona y la propiedad (una viva por persona), y la hora (`ver:{grupo}`; sin grupo, el negocio).
    await c.query(`select pg_advisory_xact_lock(hashtext('verp:' || $1 || ':' || $2))`, [userId, String(f.item)]);
    const grupo = ID.test(f.hora) ? f.hora : null;
    await c.query(`select pg_advisory_xact_lock(hashtext('ver:' || $1))`, [grupo ?? negocio]);
    await candadoAnuncio(c, negocio, f.item); // S-40 · si lo están ocultando o cambiando de estado ahora mismo, se espera y se mira ya cambiado
    const x = await contexto(c, negocio);
    const it = x ? await itemDe(c, x, String(f.item)) : null;
    if (!x || !it) { await c.query("rollback"); return no("Eso ya no se puede pedir: puede que ya no esté disponible.", "That can no longer be requested: it may no longer be available."); }
    // AUT-45 · Lo que se pide es lo que la pantalla dijo: un carro que no va por la calle no se maneja, ni en el lote ni en casa.
    if (it.que === "lote" && (f.que === "prueba" || f.casa)) { await c.query("rollback"); return no("Este vehículo no puede ir por la calle: no hay prueba de manejo. Puedes verlo en el lote.", "This vehicle is not street legal: there is no test drive. You can see it on the lot.", { precio: true }); }
    if ((it.que === "prueba" || it.que === "lote") && f.que !== it.que) { await c.query("rollback"); return no("El dealer cambió este vehículo mientras mirabas. Revísalo y vuelve a enviar.", "The dealer changed this vehicle while you were looking. Check it and send again.", { precio: true }); }
    // AUT-49 · Se guarda lo que la persona vio, o no se guarda.
    if (f.visto !== vistoDe(it.copia)) { await c.query("rollback"); return no("El precio o las condiciones cambiaron mientras mirabas. Revísalos y vuelve a enviar.", "The price or the terms changed while you were looking. Check them and send again.", { precio: true }); }
    const notaVa = x.rubro === "inm" ? "" : nota;
    if (x.off.svc || x.off.citas) { await c.query("rollback"); return no(`${x.name} no recibe solicitudes en la app por ahora: llama al lugar.`, `${x.name} is not taking requests in the app right now: call the place.`); }
    // DI (0787) · Precalificarse con un dealer, solo donde el financiamiento de autos está abierto (la hipoteca de Bienes Raíces no entra aquí).
    if (it.que === "precal" && x.rubro === "dealer" && !(await formaExigir(c, "auto_financiamiento", x.id))) { await c.query("rollback"); return { ok: false, msg: FORMA_CERRADA }; }
    // Free recibe solicitudes, hasta 10 al mes (§6 #6).
    if (x.plan !== "pro" && x.usados >= x.cap) { await c.query("rollback"); return no(`${x.name} ya recibió las solicitudes de este mes en la app: llama al lugar.`, `${x.name} already got this month's in-app requests: call the place.`); }
    // La hora: tiene que ser una de las que se ofrecen ahora.
    const H = await horasDe(c, x, it, userId), h = H.find((z) => z.id === f.hora);
    if (!h) { await c.query("rollback"); return no("Esa hora ya no está. Elige otra.", "That time is gone. Pick another.", { hora: true }); }
    if (h.libres != null && h.libres < 1) { await c.query("rollback"); return no("Esa hora ya la tomó otra persona. Elige otra.", "Someone else just took that time. Pick another.", { hora: true }); }
    // Una viva por persona y propiedad o carro (o servicio); y hasta 5 esperando respuesta en total.
    if ((await c.query(`select 1 from operations where user_id = $1 and kind = 'visit' and business_id = $2 and details->>'item_id' = $3 and status = any($4::text[]) limit 1`, [userId, x.id, it.id, VIVAS])).rowCount)
      { await c.query("rollback"); return no("Ya tienes una solicitud viva para esto. Mírala en Mi cuenta.", "You already have a live request for this. See it in My account."); }
    if (((await c.query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1 and kind = 'visit' and status in ('pending', 'change_proposed')`, [userId])).rows[0]?.n ?? 0) >= 5)
      { await c.query("rollback"); return no("Tienes 5 solicitudes esperando respuesta. Espera a que te contesten.", "You have 5 requests waiting for a reply. Wait for an answer."); }
    // Prueba de manejo: la licencia se marca, nunca se pide el número; en casa, solo si el dealer la ofrece.
    if (it.que === "prueba" && f.licencia !== true) { await c.query("rollback"); return no("Marca que tienes licencia de conducir vigente.", "Check that you have a valid driver’s license."); }
    const enCasa = it.que === "prueba" && !!f.casa;
    if (enCasa && !x.homeTest) { await c.query("rollback"); return no("Este dealer no hace la prueba en tu casa.", "This dealer does not do test drives at your home."); }
    const calle = enCasa ? limpio(f.casa?.calle, 120) : "", zip = enCasa ? limpio(f.casa?.zip, 5) : "";
    if (enCasa && (calle.length < 4 || !/^\d{5}$/.test(zip))) { await c.query("rollback"); return no("Escribe la calle y el código postal de donde te recogen.", "Write the street and ZIP code where they pick you up."); }
    let trade: TradeIn | null = null;
    if ((it.que === "prueba" || it.que === "lote") && f.trade && x.trade) {
      const y = Math.round(Number(f.trade.year)), mk = limpio(f.trade.make, 30), md = limpio(f.trade.model, 30), mi = f.trade.miles == null || (f.trade.miles as unknown) === "" ? null : Math.round(Number(f.trade.miles));
      if (!(y >= 1950 && y <= Number(x.hoy.slice(0, 4)) + 1) || mk.length < 2 || md.length < 1 || (mi != null && !(mi >= 0 && mi <= 999999))) { await c.query("rollback"); return no("Revisa el carro que das a cambio: año, marca, modelo y millas.", "Check your trade-in: year, make, model and miles."); }
      trade = { year: y, make: mk, model: md, miles: mi };
    }
    const ini = (await c.query<{ t: string }>(`select ((($1::date + make_interval(mins => $2::int)) at time zone $3))::text as t`, [h.dia, h.min, x.tz])).rows[0]!.t;
    const p = await plazo(c, x.id, ini);
    if (!p.ok) { await c.query("rollback"); return no("Esa hora es muy pronto para que te confirmen. Elige otra.", "That time is too soon for them to confirm. Pick another.", { hora: true }); }
    const numero = `D-${(await c.query<{ n: string }>(`select nextval('visit_seq')::text as n`)).rows[0]!.n}`;
    // Lo que importa se COPIA al enviar (copiaDelPrecio).
    const cp = it.copia;
    const det = { rubro: x.rubro, what: it.que, item_id: it.id, group_id: grupo, item: it.name, sub: it.sub, kind: it.kind, dia: h.dia, min: h.min,
      rent_cents: cp.rent, deposit_cents: cp.dep, app_fee_cents: cp.appFee, fees: cp.fees, move_in_cents: cp.moveIn, price_cents: cp.price, est_cuota_cents: cp.cuota, est_down_pct: cp.downPct,
      otd_cents: cp.puerta?.otd ?? null, doc_fee_cents: cp.puerta?.fee ?? null, puerta: cp.puerta, est_payment: cp.est, bhph: cp.bhph, title: cp.titulo, miles: cp.miles, year: cp.year, svc_cents: cp.svcCents,
      papers: it.papers, ssn_req: it.ssnReq, solo_zona: it.soloZona, zip: it.zip, ciudad: x.ciudad, at_home: enCasa, has_license: it.que === "prueba" ? true : null, trade_in: trade, sms: f.sms !== false };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, customer_note, details, party_size, subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, answer_from, client_key, is_test, free_quota_month)
       values ($1, 'visit', $2, $3, $4, 'pending', $5::timestamptz, nullif($6, ''), $7::jsonb, 1, 0, 0, 0, 'none', $8::timestamptz, $12::timestamptz, $9, $10, $11) returning id::text`,
      [numero, x.city, x.id, userId, ini, notaVa, JSON.stringify(det), p.rb, f.clave, entorno !== "produccion", x.plan === "pro" ? null : x.mes, p.abre])).rows[0]!.id;
    // La hora, dentro del candado (la base no deja pasarse).
    if (grupo) {
      const up = await c.query(`update class_groups set seats_booked = seats_booked + 1, updated_at = now() where id = $1::bigint and status = 'open' and seats_total - seats_outside - seats_booked >= 1`, [grupo]);
      if (!up.rowCount) { await c.query("rollback"); return no("Esa hora ya la tomó otra persona. Elige otra.", "Someone else just took that time. Pick another.", { hora: true }); }
    }
    if (enCasa) {
      await ponerAcceso(c, { usuario: userId }); // E5 (BM) · op_private tiene RLS: la escribe quien pide la visita
      await c.query(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, 'casa', $2)`, [op, cifrar(JSON.stringify({ calle, zip }))]);
    }
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'vis_sent', 'user', $2)`, [op, userId]);
    await c.query("commit");
    return { ok: true, numero };
  } catch (err) {
    await c.query("rollback").catch(() => undefined);
    const fuera = textoParteFuera(err, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw err;
  } finally {
    c.release();
  }
}

/* ── S-40 · El anuncio que el equipo saca de la vista. items.status = 'hidden' solo lo pone To'Latino (el dueño cambia el estado de su
   propiedad o su carro). Dos maneras:
   - Ocultar, o la pausa por una revisión: retirarAnuncio(…, "equipo") cancela las vivas en la misma transacción y avisa a las dos partes.
   - Solo pausar: las vivas siguen, EN ESPERA (EN_PAUSA): sin dirección, sin recordatorio, sin confirmar ni aceptar otra hora. Si la pausa sigue
     cuando vence su plazo o faltan 2 horas, se cancelan con el mismo aviso (barrerVisitas).
   Todo lo que cambia una visita o el anuncio toma los candados en UN orden: negocio, artículo, visita (candadoAnuncio y cerrarAnuncio), el mismo del equipo
   (que empieza por el negocio): así dos a la vez se esperan y ninguno se corta. ── */
export const EN_PAUSA = `((o.status in ('pending', 'change_proposed') or (o.status = 'confirmed' and o.scheduled_at > now()))
  and exists (select 1 from items ip where ip.id = entero_o_nulo(o.details->>'item_id') and ip.business_id = o.business_id and ip.status = 'hidden'))`;
/* S-58 · La prueba de manejo o la oferta por un carro a un dealer que hoy no tiene su licencia al día: la que espera respuesta no se confirma ni cambia de hora (vence sola, o el negocio dice
   que no); la ya confirmada sigue y se avisa a las dos partes (avisarSinLicencia). Una cita o una precalificación no anuncian un carro. */
const SIN_LICENCIA = `(o.details->>'rubro' = 'dealer' and o.details->>'what' in ('prueba', 'oferta') and not anuncio_permitido(o.business_id, 'auto'))`;
const MARCA_AHORA = `to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const sinLicMsg = (yo: boolean) => yo ? no("Tu licencia de dealer no está al día: por ahora no puedes confirmar solicitudes. Renuévala en Tu página › Tus licencias.", "Your dealer license is not current: you can’t confirm requests right now. Renew it in Your page › Your licenses.")
  : no("La licencia de este negocio no está al día: por ahora no puede confirmar la hora. No se cobró nada.", "This business’s license is not current: it can’t confirm the time right now. You were not charged.");
const candadoNegocio = (c: PoolClient, negocio: string) => c.query(`select 1 from businesses where id = $1 for key share`, [negocio]);
async function candadoAnuncio(c: PoolClient, negocio: string, itemId: unknown) {
  await candadoNegocio(c, negocio);
  await c.query(`select 1 from items where id = entero_o_nulo($1) and business_id = $2 for share`, [String(itemId ?? ""), negocio]);
}
/* El dueño que cambia el estado y el equipo que revisa: el mismo candado, el fuerte. Va antes que la fila de la propiedad o del carro. */
export async function cerrarAnuncio(c: PoolClient, negocio: string, itemId: string) {
  await candadoNegocio(c, negocio);
  await c.query(`select 1 from items where id = entero_o_nulo($1) and business_id = $2 for update`, [String(itemId), negocio]);
}
const enPausaMsg = () => no("Este anuncio está en pausa mientras To'Latino lo revisa. Te avisamos cuando termine.", "This listing is paused while To'Latino reviews it. We will let you know when it is done.");

/* ── Datos y avisos ── */
type Op = { id: string; num: string; biz: string; negocio: string; uid: string; cliente: string | null; status: string; detail: string | null; tz: string; city: string; det: Record<string, any>; at: string; sent: string; pausa: boolean; sinLic: boolean };
const SEL = `select o.id::text, o.number as num, o.business_id as biz, b.name as negocio, o.user_id::text as uid, nullif(u.first_name, '') as cliente, o.status, o.status_detail as detail,
                    c.timezone as tz, o.city_id as city, o.details as det, o.scheduled_at::text as at, o.sent_at::text as sent, ${SIN_LICENCIA} as "sinLic", ${EN_PAUSA} as pausa
               from operations o join businesses b on b.id = o.business_id and o.kind = 'visit' join cities c on c.id = o.city_id join users u on u.id = o.user_id`;
async function leer(c: Q, where: string, args: unknown[], lock = false): Promise<Op | null> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — leer() es privada y cada llamada de este archivo pasa una condición fija con $1/$2
  return (await c.query<Op>(`${SEL} where o.kind = 'visit' and ${where}${lock ? " for update of o" : ""}`, args)).rows[0] ?? null;
}
const lockV = (c: PoolClient, k: string) => c.query(`select pg_advisory_xact_lock(hashtext('ver:' || $1))`, [k]);
async function ev(c: PoolClient, op: string, kind: string, actor: "user" | "member" | "system", actorId: string | null, note?: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);
}
/* Los cupos que tiene tomados una visita viva: el de su hora; si espera respuesta a otra hora, el propuesto (el pedido ya se soltó); y confirmada con una propuesta abierta, los dos.
   Es la ÚNICA cuenta: quien cierra una visita suelta esto, con la fila bloqueada y en la misma transacción en que cambia su estado. */
const grupoVivo = (o: Pick<Op, "status" | "det">): string[] =>
  [...new Set((o.status === "change_proposed" ? [o.det.alt_group_id] : o.status === "confirmed" ? [o.det.group_id, o.det.alt_group_id] : [o.det.group_id]).filter((g) => g != null && ID.test(String(g))).map(String))];
/* Los candados de esas horas (o del negocio, si no llevan cupo) y de las que se van a tomar, siempre ordenados. */
async function candadosHora(c: PoolClient, o: Op, mas: unknown[] = []) {
  const g = grupoVivo(o);
  for (const k of [...new Set([...(g.length ? g : [o.biz]), ...mas.map(String).filter((x) => ID.test(x))])].sort()) await lockV(c, k);
}
/* Las filas de varios cupos se bloquean en un solo orden: dos que tocan los mismos se esperan y ninguno se corta. */
const filasCupo = (c: PoolClient, grupos: string[]) => c.query(`select 1 from class_groups where id = any($1::bigint[]) order by class_groups.id for update`, [grupos]);
async function soltar(c: PoolClient, grupos: string[]) {
  if (!grupos.length) return;
  await filasCupo(c, grupos);
  await c.query(`update class_groups set seats_booked = greatest(0, seats_booked - 1), updated_at = now() where id = any($1::bigint[])`, [grupos]);
}
/* Toma un cupo y suelta los otros, o no toca ninguno (false: ya no estaba libre). `toma` nulo: una hora sin cupo. */
async function pasarCupo(c: PoolClient, toma: string | null, suelta: string[]): Promise<boolean> {
  await filasCupo(c, [...suelta, ...(toma ? [toma] : [])]);
  if (toma && !(await c.query(`update class_groups set seats_booked = seats_booked + 1, updated_at = now() where id = $1::bigint and status = 'open' and seats_total - seats_outside - seats_booked >= 1`, [toma])).rowCount) return false;
  await soltar(c, suelta);
  return true;
}
/* La otra hora que propuso el negocio y nadie contestó. En una solicitud el plazo es el de la visita (una pausa lo corre); en una confirmada, el de la propuesta. */
type Prop = { id: string; v: { group_id: string | null; dia: string; min: number; at: string }; vencida: boolean; avisada: boolean };
async function propuestaViva(c: Q, o: Op): Promise<Prop | null> {
  return (await c.query<Prop>(
    `select p.id::text, p.proposed as v, coalesce(case when o.status = 'change_proposed' then o.respond_by else p.respond_by end <= clock_timestamp(), false) as vencida,
            exists (select 1 from notifications n where n.ref_kind = 'visit' and n.ref_id = o.number and n.user_id = o.user_id and n.tpl = 'vis_prop' and n.created_at >= p.created_at) as avisada
       from change_proposals p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.side = 'business' and p.status = 'open' order by p.id desc limit 1`, [o.id])).rows[0] ?? null;
}
/* Cierra la propuesta de una CONFIRMADA (con la fila bloqueada) y suelta solo su cupo: la visita sigue a su hora. false: ya no había. */
async function cerrarOtra(c: PoolClient, o: Op, como: "declined" | "expired"): Promise<boolean> {
  if (!(await c.query(`update change_proposals set status = $2, answered_at = now() where operation_id = $1::bigint and side = 'business' and status = 'open'`, [o.id, como])).rowCount) return false;
  await c.query(`update operations set details = details || '{"alt_group_id": null, "alt": null}'::jsonb, updated_at = now() where id = $1::bigint`, [o.id]);
  await soltar(c, grupoVivo(o).filter((g) => g === String(o.det.alt_group_id)));
  return true;
}
/* La hora de una visita que nadie aceptó, para lib/partes-cierre.ts: dentro de su transacción y con el candado puesto. */
export const soltarHora = (c: PoolClient, o: Pick<Op, "status" | "det">) => soltar(c, grupoVivo(o));
const queDe = (o: Op) => (o.det.what as QueVis) ?? "visita";
/* 25 nov (LAUNCH e) · Lo que dicen los avisos, en los dos idiomas (avisos › avisar pone el de quien lo recibe): el artículo y el día de la visita. */
const itemL = (o: Op): Bi | string => { const it = o.det.item as Bi | undefined; return it?.es ? { es: it.es, en: it.en || it.es } : ""; };
const cuandoBi = (dia: string, min: number): Bi => ({ es: cuandoVis(dia, min, true), en: cuandoVis(dia, min, false) });
const cuandoL = (o: Op) => cuandoBi(String(o.det.dia), Number(o.det.min));
/* La dirección que le llega al cliente al confirmar (Bienes Raíces: la de la propiedad; Autos: la del lote, o «en tu casa»). */
async function direccionCliente(c: Q, o: Op): Promise<string | null> {
  const que = queDe(o);
  if (o.pausa) return null; // S-40 · en espera: la dirección no sale
  if (que === "precal" || que === "oferta") return null;
  if (que === "visita") {
    const r = (await c.query<{ d: string | null }>(`select pl.addr_line || coalesce(', ' || pl.zip, '') as d from property_listings pl where pl.item_id = $1::bigint and pl.business_id = $2`, [String(o.det.item_id), o.biz])).rows[0];
    return r?.d ?? null;
  }
  if (o.det.at_home) return null;
  return (await c.query<{ d: string | null }>(`select case when works_from_home then null else address end as d from businesses where id = $1`, [o.biz])).rows[0]?.d ?? null;
}
async function avisarCliente(o: Op, tpl: string, extra: Record<string, string | Bi> = {}) {
  const { avisar } = await import("./avisos");
  await avisar(o.uid, tpl, { negocio: o.negocio, num: o.num, cuando: cuandoL(o), dir: "", item: itemL(o), motivo: "", hora: horaVis(Number(o.det.min)), ...extra }, { href: `/vis/${o.num}`, ref: ["visit", o.num], sinSms: o.det.sms === false });
}
/* 25 nov (LAUNCH «el dinero dice lo que pasó» e) · Cada valor del aviso al negocio en los dos idiomas: avisos › avisar pone el del dueño que lo recibe
   (antes el servicio, las personas y el día salían en español también en un aviso en inglés). Guardián avisoNegUnIdioma. */
async function avisarNeg(o: Op, tpl: string, extra: VarsNegocio = {}) {
  const { avisarNegocio } = await import("./avisos");
    await avisarNegocio(o.biz, tpl, { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: o.num, cuando: cuandoL(o), item: itemL(o),
    que: QUE[queDe(o)].n, extra: "", vence: "", ...extra }, { href: `/panel/${o.biz}/hoy?det=vis:${o.num}`, ref: ["visit", o.num] });
}
export async function avisarVisitaNueva(numero: string) {
  const o = await leer(db(), "o.number = $1", [numero]);
  if (!o) return;
  const v = (await db().query<{ h: string; d: string; m: string }>(`select to_char(respond_by at time zone $2, 'FMHH12:MI AM') as h, to_char(respond_by at time zone $2, 'FMDD/FMMM') as d, to_char(respond_by at time zone $2, 'FMMM/FMDD') as m from operations where id = $1::bigint`, [o.id, o.tz])).rows[0];
  await avisarNeg(o, "biz_vis", { vence: v ? { es: `${v.h} del ${v.d}`, en: `${v.h} on ${v.m}` } : "",
    extra: { es: o.det.at_home ? " En su casa." : "", en: o.det.at_home ? " At their home." : "" } }); // S-42 · el carro a cambio se ve en el panel, no en el aviso
}
/* AUT-45 · Una prueba pedida antes de que el dealer dijera que el carro no va por la calle: ya no se confirma ni se acepta. */
const NO_SE_MANEJA = { ok: false as const, msg: { es: "Este vehículo no puede ir por la calle: no se hace prueba de manejo. Cancela esta solicitud; se puede pedir verlo en el lote.", en: "This vehicle is not street legal: no test drive. Cancel this request; seeing it on the lot can be requested." } };
async function noSeManeja(c: Q, o: Op): Promise<boolean> {
  if (queDe(o) !== "prueba") return false;
  const v = (await c.query<{ title: string; street: boolean }>(`select title, street_legal as street from vehicle_listings where item_id = $1::bigint and business_id = $2`, [String(o.det.item_id), o.biz])).rows[0];
  return !!v && noCircula(v);
}
type ResV = { ok: true } | { ok: false; msg: Bi };
const yaCambio = () => no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");

/* ── El negocio responde: Confirmar · Otra hora · No se puede ── */
/* 24 dic (CIT-3, regla 10) · ¿El negocio cerró esa hora después de que se pidiera o se propusiera? Con cupo, solo un día cerrado entero (o «Cerrar por hoy»); sin cupo, la hora entera dentro de su
   horario. Lo que dijo que atiende igual sigue en pie. */
async function cierraVis(c: Q, o: Op, dia: string, min: number): Promise<boolean> {
  const ig = o.det.igual as { ymd?: string; m?: number } | undefined;
  if (ig?.ymd === dia && ig.m === min) return false;
  return (await c.query<{ no: boolean }>(
    `select negocio_dia_cerrado(b.id, $2::date) or coalesce(b.closed_on = $2::date, false) or (not $4::boolean and not exists (select 1 from jsonb_array_elements(negocio_rangos_dia(b.id, $2::date)) r
              where $3::int >= extract(epoch from (r->>0)::time) / 60 and $3::int + 60 <= case when (r->>1)::time <= (r->>0)::time then 1440 else extract(epoch from (r->>1)::time) / 60 end)) as no
       from businesses b where b.id = $1`, [o.biz, dia, min, CON_CUPO.includes(queDe(o))])).rows[0]?.no === true;
}
/* La hora que se va a proponer, mirada otra vez dentro de los candados. */
async function elegirHora(c: PoolClient, negocio: string, o: Op, alt: unknown): Promise<{ ok: true; h: HoraVis; x: Ctx & { rubro: RubroVis } } | { ok: false; msg: Bi; hora?: true }> {
  const x = await contexto(c, negocio);
  if (!x) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE
  const it = await itemDe(c, x, String(o.det.item_id), o.id);
  if (!it) return no("Eso ya no está disponible.", "That is no longer available.");
  const h = (await horasDe(c, x, it, null)).find((z) => z.id === String(alt ?? ""));
  if (!h || (h.libres != null && h.libres < 1)) return no("Esa hora no está libre.", "That time is not free.", { hora: true });
  if (h.dia === o.det.dia && h.min === Number(o.det.min)) return o.status === "confirmed" ? no("Esa es la hora que ya tiene.", "That is the time it already has.") : no("Esa es la misma hora que pidieron.", "That is the same time they asked for.");
  return { ok: true, h, x };
}
/* Guarda la otra hora y toma su cupo. En una solicitud se suelta la hora pedida; una confirmada sigue a la suya. La persona tiene 24 h, nunca más allá de una hora antes de la hora
   propuesta ni, en la confirmada, de la hora de su visita. null: otra persona tomó esa hora (y no se cambió nada). */
async function abrirOtraHora(c: PoolClient, o: Op, h: HoraVis, actorId: string): Promise<Limite | null> {
  const g = ID.test(h.id) ? h.id : null, conf = o.status === "confirmed", suelta = conf ? [] : grupoVivo(o);
  if (!(await pasarCupo(c, g, suelta))) return null;
  const t = (await c.query<{ ini: string; rb: string; hasta: Limite }>(
    `select z.ini::text as ini, z.rb::text as rb, ${LIMITE_SQL("z.rb", "$3")} as hasta
       from (select y.ini, least(now() + interval '24 hours', y.ini - interval '1 hour', case when o.status = 'confirmed' then o.scheduled_at end) as rb
               from operations o, (select (($1::date + make_interval(mins => $2::int)) at time zone $3) as ini) y where o.id = $4::bigint) z`, [h.dia, h.min, o.tz, o.id])).rows[0]!;
  await c.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'time', $2::jsonb, $3, 'business', $4::timestamptz)`,
    [o.id, JSON.stringify({ group_id: g, dia: h.dia, min: h.min, at: t.ini, from: { group_id: o.det.group_id, dia: o.det.dia, min: o.det.min } }), actorId, t.rb]);
  const alt = JSON.stringify({ alt_group_id: g, alt: { dia: h.dia, min: h.min } });
  if (conf) await c.query(`update operations set details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, alt]);
  else await c.query(`update operations set status = 'change_proposed', answered_at = now(), respond_by = $2::timestamptz, details = details || $3::jsonb, updated_at = now() where id = $1::bigint`, [o.id, t.rb, alt]);
  await ev(c, o.id, "vis_alt", "member", actorId, { es: `Propusiste ${cuandoVis(h.dia, h.min, true)}${conf ? "; la visita sigue a su hora" : ""}`, en: `You proposed ${cuandoVis(h.dia, h.min, false)}${conf ? "; the visit keeps its time" : ""}` });
  return t.hasta;
}
export type PasoVis = "confirmar" | "otra" | "nopuede";
/* `visto`: el día y la hora que el negocio tenía delante (slotDe). AUT-53 · Si la persona la cambió mientras tanto, no se contesta sobre una hora que no vio. */
export async function responderVisita(negocio: string, numero: string, paso: PasoVis, actorId: string, alt?: string, motivo?: string, visto?: string): Promise<ResV> {
  if (!NUM_P.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await barrerVisitas({ numero });
  const o0 = await leer(db(), "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o0) return no("Esa solicitud no existe.", "That request does not exist.");
  // Br-2 · Vivienda justa: en Bienes Raíces no se rechaza sin uno de los dos motivos cerrados; «ya se rentó» la marca rentada para todos.
  const inm = o0.det.rubro === "inm", rentada = inm && paso === "nopuede" && motivo === "rentada";
  if (inm && paso === "nopuede" && !motivoInm(motivo, queDe(o0))) return no("Elige el motivo.", "Pick the reason.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    // Los candados en orden (la hora pedida y la propuesta) para que dos respuestas no se crucen.
    await candadosHora(c, o0, paso === "otra" && alt ? [alt] : []);
    if (rentada) await cerrarAnuncio(c, negocio, String(o0.det.item_id)); // cambia el anuncio: el candado fuerte de una vez
    await candadoAnuncio(c, negocio, o0.det.item_id);
    const o = await leer(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Esa solicitud no existe.", "That request does not exist.");
    // «No se puede» vale también mientras la persona no contesta la otra hora: se cierra la propuesta y se suelta el cupo que de verdad está tomado.
    if (o.status !== "pending" && !(paso === "nopuede" && o.status === "change_proposed")) return o.status === "expired" ? no("Pasó el tiempo para responder: la solicitud venció.", "The time to reply passed: the request expired.") : yaCambio();
    if (visto != null && visto !== slotDe(String(o.det.dia), Number(o.det.min))) return no("La persona cambió la hora mientras mirabas. Revisa la nueva y contesta.", "The person changed the time while you were looking. Check the new one and reply.");
    if (rentada) { despues = () => avisarRetiradas(negocio).then(() => undefined); return yaSeRento(c, o, actorId); }
    if (paso === "nopuede") {
      await c.query(`update operations set status = 'declined', answered_at = now(), respond_by = null, details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify(inm ? { rechazo: "dia" } : {})]);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await soltar(c, grupoVivo(o));
      await ev(c, o.id, "vis_no", "member", actorId, inm ? { es: "No podía ese día", en: "Could not that day" } : undefined);
      if (inm) await (await import("./vivienda-senales")).mirarSenales(c, negocio, o.city);
      despues = async () => { await avisarCliente(o, "vis_no"); };
      return { ok: true };
    }
    if (o.pausa) return enPausaMsg();
    if (paso === "confirmar" && (await cierraVis(c, o, String(o.det.dia), Number(o.det.min)))) return no("Ese día ya no abres a esa hora. Propón otra hora, o ábrela en Hoy › «Reservas en días que cierras» y toca «La atiendo igual».", "You are no longer open at that time. Propose another time, or open it in Today › “Bookings on days you close” and tap “I will still take it”.");
    if (o.sinLic) return sinLicMsg(true);
    if (paso === "otra") {
      const e = await elegirHora(c, negocio, o, alt);
      if (!e.ok) return e;
      if (!(await abrirOtraHora(c, o, e.h, actorId))) return no("Esa hora no está libre.", "That time is not free.");
      despues = async () => { await avisarCliente(o, "vis_alt", { cuando: cuandoBi(e.h.dia, e.h.min) }); };
      return { ok: true };
    }
    if (await noSeManeja(c, o)) return NO_SE_MANEJA;
    await c.query(`update operations set status = 'confirmed', answered_at = now(), confirmed_at = now(), respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
    await ev(c, o.id, "vis_ok", "member", actorId);
    const d = await direccionCliente(c, o);
    despues = async () => { await avisarCliente(o, "vis_ok", { dir: d ? { es: ` Dirección: ${d}.`, en: ` Address: ${d}.` } : o.det.at_home ? { es: " Te recogen en tu casa.", en: " They pick you up at home." } : "" }); };
    return { ok: true };
  }).catch(sinParte("negocio")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── El negocio con una visita CONFIRMADA: proponer otra hora y retirarla (CIT-3, como citas-negocio › proponerHora y retirarHora) ── */
const VECES = 3; // cada una le llega a la persona al teléfono
const YA_NO_ABIERTA = () => no("Esa propuesta ya no está abierta. Actualiza la pantalla.", "That proposal is no longer open. Refresh the screen.");
const conAyuda = async (c: Q, o: Op) => !!(await c.query(`select 1 from help_requests where operation_id = $1::bigint and status in ('open', 'escalated') limit 1`, [o.id])).rowCount;
/* Por qué a una confirmada no se le puede proponer otra hora ahora; null: sí se puede. La misma cuenta la usan la pantalla y la acción, que la repite con la fila bloqueada. */
async function frenoOtra(c: Q, o: Op): Promise<Bi | null> {
  if (o.pausa) return enPausaMsg().msg;
  if (await conAyuda(c, o)) return { es: "Esta visita tiene una ayuda abierta. Resuélvela antes de cambiar la hora.", en: "This visit has an open help request. Resolve it before changing the time." };
  if (await propuestaViva(c, o)) return { es: "Ya propusiste otra hora. Espera la respuesta o retira tu propuesta.", en: "You already proposed another time. Wait for the answer or withdraw your proposal." };
  const f = (await c.query<{ tiempo: boolean; n: number }>(
    `select o.scheduled_at > now() + interval '15 minutes' as tiempo, (select count(*)::int from operation_events e where e.operation_id = o.id and e.kind = 'vis_alt' and e.actor = 'member') as n from operations o where o.id = $1::bigint`, [o.id])).rows[0]!;
  if (!f.tiempo) return { es: "Falta muy poco para esta visita. Llama a la persona o cancélala.", en: "This visit is about to start. Call the person or cancel it." };
  return f.n >= VECES ? { es: `Ya propusiste ${VECES} horas para esta visita. Llama a la persona o cancélala.`, en: `You already proposed ${VECES} times for this visit. Call the person or cancel it.` } : null;
}
/* Las horas libres que se pueden proponer, sin la que ya tiene. null: a esta visita no se le puede proponer otra. */
export async function horasVisNegocio(negocio: string, numero: string): Promise<HoraVis[] | null> {
  if (!NUM_P.test(numero)) return null;
  const o = await leer(db(), "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o || !(o.status === "pending" ? !o.pausa : o.status === "confirmed" && !(await frenoOtra(db(), o)))) return null;
  const x = await contexto(db(), negocio), it = x ? await itemDe(db(), x, String(o.det.item_id), o.id) : null;
  return x && it ? (await horasDe(db(), x, it, null)).filter((h) => (h.libres == null || h.libres > 0) && !(h.dia === o.det.dia && h.min === Number(o.det.min))) : null;
}
export async function proponerVisita(negocio: string, numero: string, horaId: string, actorId: string): Promise<ResV> {
  if (!NUM_P.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await barrerVisitas({ numero }); // la propuesta que ya venció se cierra antes de mirar
  const o0 = await leer(db(), "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o0) return no("Esa solicitud no existe.", "That request does not exist.");
  if (o0.status === "pending") return responderVisita(negocio, numero, "otra", actorId, String(horaId ?? ""));
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    await candadosHora(c, o0, [horaId]);
    await candadoAnuncio(c, negocio, o0.det.item_id);
    const o = await leer(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (o?.status !== "confirmed") return yaCambio();
    const freno = await frenoOtra(c, o);
    if (freno) return { ok: false, msg: freno };
    const e = await elegirHora(c, negocio, o, horaId);
    if (!e.ok) return e;
    const hasta = await abrirOtraHora(c, o, e.h, actorId);
    if (!hasta) return no("Esa hora no está libre.", "That time is not free.");
    despues = async () => { await avisarCliente(o, "vis_prop", { cuando: cuandoBi(e.h.dia, e.h.min), antes: cuandoL(o), hasta: limiteAviso(hasta) }); };
    return { ok: true };
  }).catch(sinParte("negocio")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}
/* Retirarla: solo la suya, mientras nadie la contestó, y solo en una confirmada (una solicitud no tiene otra hora a la que volver: ahí está «No se puede»). */
export async function retirarVisita(negocio: string, numero: string, actorId: string): Promise<ResV> {
  if (!NUM_P.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await barrerVisitas({ numero });
  const o0 = await leer(db(), "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o0) return no("Esa solicitud no existe.", "That request does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    await candadosHora(c, o0);
    await candadoAnuncio(c, negocio, o0.det.item_id);
    const o = await leer(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (o?.status !== "confirmed") return yaCambio();
    const p = await propuestaViva(c, o);
    if (!p || !(await cerrarOtra(c, o, "declined"))) return YA_NO_ABIERTA();
    await ev(c, o.id, "vis_alt_ret", "member", actorId, { es: `Retiraste la hora propuesta (${cuandoVis(p.v.dia, p.v.min, true)}); la visita sigue a su hora`, en: `You withdrew the proposed time (${cuandoVis(p.v.dia, p.v.min, false)}); the visit keeps its time` });
    if (p.avisada) despues = async () => { await avisarCliente(o, "vis_prop_ret"); }; // si la propuesta no le había llegado, no hay nada que decirle
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── La persona: aceptar la otra hora o «No me sirve» (flow L67) ── */
export async function decidirOtraHora(userId: string, numero: string, acepta: boolean): Promise<ResV> {
  if (!NUM_P.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await barrerVisitas({ numero });
  const o0 = await leer(db(), "o.user_id = $1 and o.number = $2", [userId, numero]);
  if (!o0) return no("Esa solicitud no existe.", "That request does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    await candadosHora(c, o0);
    await candadoAnuncio(c, o0.biz, o0.det.item_id);
    const o = await leer(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o || !["change_proposed", "confirmed"].includes(o.status)) return yaCambio();
    const conf = o.status === "confirmed"; // ya tenía su hora: decir que no, o no contestar, la deja como estaba
    const p = await propuestaViva(c, o);
    if (!p) return yaCambio();
    if (!acepta && conf) {
      await cerrarOtra(c, o, "declined");
      await ev(c, o.id, "alt_declined", "user", userId);
      despues = async () => { await avisarNeg(o, "biz_vis_prop_no"); };
      return { ok: true };
    }
    if (!acepta) {
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'alt_no', respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      await soltar(c, grupoVivo(o));
      await ev(c, o.id, "alt_declined", "user", userId);
      despues = async () => { await avisarNeg(o, "biz_vis_alt_no"); };
      return { ok: true };
    }
    if (o.pausa) return enPausaMsg(); // S-40 · aceptar vuelve a mirar el anuncio
    if (await noSeManeja(c, o)) return NO_SE_MANEJA;
    if (p.vencida) return no("Pasó el tiempo para aceptar esa hora. Actualiza la pantalla.", "The time to accept passed. Refresh the screen.");
    if (conf && (await conAyuda(c, o))) return no("Tienes una ayuda abierta con esta visita: la hora no cambia hasta que se resuelva.", "You have an open help request for this visit: the time does not change until it is resolved.");
    if (await cierraVis(c, o, p.v.dia, Number(p.v.min))) return conf ? no("El negocio ya no abre a esa hora. Toca «No me sirve»: tu visita sigue a su hora.", "The business is no longer open at that time. Tap “Doesn’t work”: your visit keeps its time.") : no("El negocio ya no abre a esa hora. Toca «No me sirve» y pide otra.", "The business is no longer open at that time. Tap “Does not work” and ask for another."); // CIT-3
    if (o.sinLic) return sinLicMsg(false);
    await c.query(`update operations set status = 'confirmed', confirmed_at = case when status = 'confirmed' then confirmed_at else now() end, respond_by = null, scheduled_at = $2::timestamptz, details = details || $3::jsonb, updated_at = now() where id = $1::bigint`,
      [o.id, p.v.at, JSON.stringify({ group_id: p.v.group_id, alt_group_id: null, alt: null, dia: p.v.dia, min: p.v.min })]);
    await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
    // Se queda con el cupo propuesto y suelta lo demás que tenía: en una confirmada, el de su hora de antes; en una solicitud, nada (ya se soltó al proponer).
    await soltar(c, grupoVivo(o).filter((g) => g !== String(p.v.group_id)));
    await ev(c, o.id, "alt_accepted", "user", userId);
    despues = async () => { await avisarNeg({ ...o, det: { ...o.det, dia: p.v.dia, min: p.v.min } }, "biz_vis_alt_ok"); };
    return { ok: true };
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── AUT-53 · La persona cambia la hora sin cancelar ── La de antes no se suelta hasta tener la nueva. En estas visitas el negocio siempre confirma a mano: la pendiente sigue pendiente y la
   confirmada vuelve a esperar su respuesta (la pantalla lo dice antes de tocar), con el plazo contado otra vez. Los mismos candados y en el mismo orden que proponerVisita y decidirOtraHora. */
const HORA_ID = /^(?:\d{1,18}|\d{4}-\d{2}-\d{2}\|\d{1,4})$/;
const horaDe = (o: Op) => (o.det.group_id != null ? String(o.det.group_id) : slotDe(String(o.det.dia), Number(o.det.min)));
const NO_RECIBE = (n: string): Bi => ({ es: `${n} no recibe solicitudes en la app por ahora. Llama o escríbele para cambiar la hora.`, en: `${n} is not taking requests in the app right now. Call or message them to change the time.` });
const YA_NO_ESTA: Bi = { es: "Eso ya no está disponible: la hora no se puede cambiar.", en: "That is no longer available: the time cannot be changed." };
const CAMBIOS = `(select count(*)::int from operation_events e where e.operation_id = o.id and e.kind = 'vis_cambio' and e.actor = 'user')`;
/* Por qué la persona no puede cambiar la hora ahora; null: sí puede. La misma cuenta la usan la pantalla y la acción, que la repite con la fila bloqueada. */
async function frenoCambio(c: Q, o: Op): Promise<Bi | null> {
  if (o.pausa) return enPausaMsg().msg;
  if (await propuestaViva(c, o)) return { es: "El negocio te propuso otra hora. Contéstala primero.", en: "The business proposed another time. Answer it first." };
  if (!["pending", "confirmed"].includes(o.status)) return yaCambio().msg;
  if (await conAyuda(c, o)) return { es: "Tienes una ayuda abierta con esta visita: la hora no cambia hasta que se resuelva.", en: "You have an open help request for this visit: the time does not change until it is resolved." };
  const f = (await c.query<{ tiempo: boolean; vencida: boolean; n: number }>(
    `select o.scheduled_at > now() + interval '15 minutes' as tiempo, coalesce(o.status = 'pending' and o.respond_by <= clock_timestamp(), false) as vencida, ${CAMBIOS} as n from operations o where o.id = $1::bigint`, [o.id])).rows[0]!;
  if (f.vencida) return { es: "Pasó el tiempo para que te respondieran: la solicitud venció.", en: "The time for them to reply passed: the request expired." };
  if (!f.tiempo) return { es: "Falta muy poco para esa hora, o ya pasó: ya no se puede cambiar. Escríbele al negocio.", en: "That time is about to start, or already passed: it can no longer be changed. Message the business." };
  if (f.n >= VECES) return { es: `Ya cambiaste la hora ${VECES} veces. Si no puedes ir, cancela o escríbele al negocio.`, en: `You already changed the time ${VECES} times. If you cannot go, cancel or message the business.` };
  return (await noSeManeja(c, o)) ? NO_SE_MANEJA.msg : null;
}
export type CambioVis = { horas: HoraVis[]; quedan: number } | { no: Bi };
/* Las horas a las que puede pasarla, sin la que ya tiene. null: no es suya o ya terminó. */
export async function horasVisCliente(userId: string, numero: string): Promise<CambioVis | null> {
  if (!NUM_P.test(numero)) return null;
  const o = await leer(db(), "o.user_id = $1 and o.number = $2", [userId, numero]);
  if (!o || !VIVAS.includes(o.status)) return null;
  const freno = await frenoCambio(db(), o);
  if (freno) return { no: freno };
  const x = (await puedeEmpezarNuevo({ negocio: o.biz, persona: userId })).ok ? await contexto(db(), o.biz) : null;
  if (!x) return { no: textoParte("negocio", "cliente") };
  if (x.off.svc || x.off.citas) return { no: NO_RECIBE(x.name) };
  const it = await itemDe(db(), x, String(o.det.item_id));
  if (!it) return { no: YA_NO_ESTA };
  const s = (await db().query<{ hoyNo: boolean; n: number }>(`select coalesce(b.closed_on = $2::date, false) as "hoyNo", ${CAMBIOS} as n from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint`, [o.id, x.hoy])).rows[0]!;
  return { quedan: VECES - s.n, horas: (await horasDe(db(), x, it, userId)).filter((h) => h.id !== horaDe(o) && !(s.hoyNo && h.dia === x.hoy)) };
}
/* `visto`: el estado y la hora que la pantalla enseñaba. Si ya no son esos (otro toque, o el negocio contestó mientras tanto) no se cambia nada; el mismo toque repetido dice que ya está. */
export async function cambiarHoraVisita(userId: string, numero: string, horaId: string, visto: { estado: string; dia: string; min: number }): Promise<{ ok: true } | { ok: false; msg: Bi; hora?: true }> {
  if (!NUM_P.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  const quiere = String(horaId ?? "");
  if (!HORA_ID.test(quiere)) return no("Elige día y hora.", "Choose day and time.");
  await barrerVisitas({ numero }); // lo que ya venció se cierra antes de mirar
  const o0 = await leer(db(), "o.user_id = $1 and o.number = $2", [userId, numero]);
  if (!o0) return no("Esa solicitud no existe.", "That request does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<{ ok: true } | { ok: false; msg: Bi; hora?: true }> => {
    await candadosHora(c, o0, [quiere]);
    await candadoAnuncio(c, o0.biz, o0.det.item_id);
    const o = await leer(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o || !VIVAS.includes(o.status)) return yaCambio();
    const mismaHora = visto?.dia === o.det.dia && Number(visto?.min) === Number(o.det.min);
    if (!mismaHora || visto.estado !== o.status) return !mismaHora && o.status !== "change_proposed" && quiere === horaDe(o) ? { ok: true } : yaCambio();
    const freno = await frenoCambio(c, o);
    if (freno) return { ok: false, msg: freno };
    const sigue = await puedeEmpezarNuevo({ negocio: o.biz, persona: userId }, c);
    if (!sigue.ok) return { ok: false, msg: textoParte(sigue.parte, "cliente") };
    if (quiere === horaDe(o)) return no("Esa es la hora que ya tienes. Elige otra.", "That is the time you already have. Pick another.");
    const antes = cuandoL(o), tomada = no(`Esa hora ya no está libre. La tuya sigue igual: ${antes.es}.`, `That time is no longer open. Yours stays the same: ${antes.en}.`, { hora: true });
    const e = await elegirHora(c, o.biz, o, quiere);
    if (!e.ok) return e.hora ? tomada : { ok: false, msg: YA_NO_ESTA };
    if (!(await itemDe(c, e.x, String(o.det.item_id)))) return { ok: false, msg: YA_NO_ESTA }; // sin su permiso no se ofrecen horas nuevas (como horasVisCliente); la que ya tiene sigue en pie
    if (e.x.off.svc || e.x.off.citas) return { ok: false, msg: NO_RECIBE(e.x.name) };
    if (await cierraVis(c, o, e.h.dia, e.h.min)) return no(`El negocio ya no abre a esa hora. La tuya sigue igual: ${antes.es}.`, `The business is no longer open at that time. Yours stays the same: ${antes.en}.`, { hora: true });
    const ini = (await c.query<{ t: string }>(`select ((($1::date + make_interval(mins => $2::int)) at time zone $3))::text as t`, [e.h.dia, e.h.min, o.tz])).rows[0]!.t;
    const p = await plazo(c, o.biz, ini);
    if (!p.ok) return no("Esa hora es muy pronto para que te confirmen. Elige otra.", "That time is too soon for them to confirm. Pick another.", { hora: true });
    const g = ID.test(e.h.id) ? e.h.id : null, conf = o.status === "confirmed", ahora = cuandoBi(e.h.dia, e.h.min);
    if (!(await pasarCupo(c, g, grupoVivo(o)))) return tomada;
    // El tiempo de respuesta sigue contando en una pendiente que ya corría con el local abierto (como moverHora); una confirmada lo empieza de nuevo.
    const hasta = (await c.query<{ hasta: Limite }>(
      `update operations set status = 'pending', scheduled_at = $2::timestamptz, respond_by = $3::timestamptz, confirmed_at = null, answered_at = null, details = details || $5::jsonb, updated_at = now(),
              answer_from = case when status = 'pending' and coalesce(answer_from <= now(), true) and coalesce($4::timestamptz <= now(), false) then answer_from else coalesce($4::timestamptz, now()) end
        where id = $1::bigint returning ${LIMITE_SQL("respond_by", "$6")} as hasta`, [o.id, ini, p.rb, p.abre, JSON.stringify({ group_id: g, dia: e.h.dia, min: e.h.min }), o.tz])).rows[0]!.hasta;
    await ev(c, o.id, "vis_cambio", "user", userId, { es: `Cambió la hora: ${ahora.es}, antes ${antes.es}${conf ? ". Hay que confirmarla otra vez" : ""}`, en: `Changed the time: ${ahora.en}, was ${antes.en}${conf ? ". It needs to be confirmed again" : ""}` });
    despues = async () => { await avisarNeg(o, "biz_vis_cambio", { cuando: ahora, antes, vence: venceTxt(hasta) }); };
    return { ok: true };
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* Br-2 · «Ya se rentó» (o «ya se vendió») al rechazar o cancelar: no es una excusa para una persona, saca el anuncio para TODOS. Todas las visitas vivas se cancelan sin culpa en esta misma
   transacción. Si vuelve a publicarse antes de 30 días, va a revisión (lib/vivienda-senales.ts). Quien llama ya tiene el candado fuerte del anuncio y leyó la visita con su fila. */
async function yaSeRento(c: PoolClient, o: Op, actorId: string): Promise<ResV> {
  const I = await import("./inmuebles"), item = String(o.det.item_id);
  const d = (await c.query<{ deal: string }>(`select i.svc_kind as deal from items i join property_listings pl on pl.item_id = i.id where i.id = $1::bigint and i.business_id = $2 and i.removed_at is null`, [item, o.biz])).rows[0]?.deal;
  if (!d) return no("Esa propiedad ya no está.", "That property is gone.");
  const estado = d === "venta" ? "sold" : "rented", r = await I.cambiarEstadoPropiedad(c, o.biz, item, estado);
  if (!r.ok) return { ok: false, msg: { es: r.es, en: r.en } };
  await retirarAnuncio(c, o.biz, item, estado); // si ya estaba marcada, sus visitas vivas también salen
  await c.query(`update operations set details = details || '{"rechazo":"rentada"}'::jsonb, answered_at = coalesce(answered_at, now()), updated_at = now() where id = $1::bigint`, [o.id]);
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'inm.propiedad.estado', 'business', $2, $3, $4::jsonb)`, [actorId, o.biz, o.city, JSON.stringify({ item, estado, desde: `visita ${o.num}` })]);
  await I.recalcularFiltrosInm(c, o.biz);
  return { ok: true };
}

/* ── Cancelar: la persona, gratis siempre y con un toque (cancelarSiempreSePuede); el negocio, una confirmada y con motivo ── */
export async function cancelarVisita(por: { userId: string } | { negocio: string; actorId: string }, numero: string, motivo?: string): Promise<ResV> {
  if (!NUM_P.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  const cliente = "userId" in por, mot0 = limpio(motivo, 200);
  if (!cliente && mot0.length < 4 && !motivoInm(mot0, "visita")) return no("Escribe el motivo: la persona lo ve.", "Write the reason: the person sees it.");
  const w = cliente ? ["o.user_id = $1 and o.number = $2", [por.userId, numero]] as const : ["o.business_id = $1 and o.number = $2", [por.negocio, numero]] as const;
  const o0 = await leer(db(), w[0], [...w[1]]);
  if (!o0) return no("Esa solicitud no existe.", "That request does not exist.");
  // Br-2 · Vivienda justa: el negocio cancela una visita de Bienes Raíces solo con un motivo cerrado, nunca con texto libre.
  const inm = !cliente && o0.det.rubro === "inm", rentada = inm && mot0 === "rentada";
  if (inm && !motivoInm(mot0, queDe(o0))) return no("Elige el motivo.", "Pick the reason.");
  const mot: Bi = inm ? MOTIVO_INM[mot0 as MotivoInm] : { es: mot0, en: mot0 };
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    await candadosHora(c, o0);
    if (rentada) await cerrarAnuncio(c, o0.biz, String(o0.det.item_id));
    const o = await leer(c, w[0], [...w[1]], true);
    if (!o || !VIVAS.includes(o.status)) return yaCambio();
    if (!cliente && o.status !== "confirmed") return no("Una solicitud que espera se responde con «No se puede».", "A pending request is answered with “Cannot”.");
    if (rentada) { despues = () => avisarRetiradas(o.biz).then(() => undefined); return yaSeRento(c, o, (por as { actorId: string }).actorId); }
    await c.query(`update operations set status = 'cancelled', cancelled_by = $2, cancelled_at = now(), cancel_reason = $3, respond_by = null, details = details || $4::jsonb, updated_at = now() where id = $1::bigint`,
      [o.id, cliente ? "user" : "business", cliente ? (o.status === "confirmed" ? "cliente" : "solicitud") : "negocio", JSON.stringify(cliente ? {} : inm ? { rechazo: "dia" } : { motivoNeg: mot0 })]);
    await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
    await soltar(c, grupoVivo(o));
    await ev(c, o.id, cliente ? "vis_cx" : "vis_biz_cx", cliente ? "user" : "member", cliente ? (por as { userId: string }).userId : (por as { actorId: string }).actorId, cliente ? undefined : { es: `Canceló el negocio: ${mot.es}`, en: `Cancelled by the business: ${mot.en}` });
    if (inm) await (await import("./vivienda-senales")).mirarSenales(c, o.biz, o.city);
    despues = cliente ? async () => { await avisarCliente(o, "vis_cx"); await avisarNeg(o, "biz_vis_cx"); } : async () => { await avisarCliente(o, "vis_biz_cx", { motivo: mot }); };
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── El negocio marca: Pasó · No vino (solo inserción, sin multa). 3 «No vino» en 30 días → cola «Plantones». ── */
export async function marcarVisita(negocio: string, numero: string, que: "paso" | "no_vino", actorId: string): Promise<ResV> {
  if (!NUM_P.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    const o = await leer(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed") return yaCambio();
    if (!(await c.query<{ ok: boolean }>(`select scheduled_at <= now() + interval '15 minutes' as ok from operations where id = $1::bigint`, [o.id])).rows[0]?.ok) return no("Todavía no es la hora.", "It is not time yet.");
    await c.query(`update operations set status = 'done', done_at = now(), status_detail = $2, updated_at = now() where id = $1::bigint`, [o.id, que === "no_vino" ? "noshow" : null]);
    await cerrarOtra(c, o, "expired"); // si quedaba una propuesta sin contestar, ya no tiene sentido
    await ev(c, o.id, que === "no_vino" ? "vis_noshow" : "vis_done", "member", actorId);
    if (que === "no_vino" && o.det.rubro === "inm") await (await import("./vivienda-senales")).mirarSenales(c, negocio, o.city);
    if (que === "no_vino") await c.query(
      `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
       select 'plantones', 'business', b.id, b.id, b.city_id, 'normal' from businesses b
        where b.id = $1 and (select count(*) from operations o where o.business_id = b.id and o.kind = 'visit' and o.status_detail = 'noshow' and o.done_at > now() - interval '30 days') >= 3
       on conflict do nothing`, [negocio]);
    // POR-10 · A la persona, que marcaron que no fue y dónde decir que sí.
    despues = async () => { await avisarCliente(o, que === "no_vino" ? "vis_noshow" : "vis_resena"); };
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── Se rentó o se vendió (o se ocultó): las visitas vivas se cancelan SIN CULPA en la misma transacción del cambio de estado; el aviso
   sale después (avisarRetiradas, también desde el barrido por si algo falló). La reseña no se abre. ── */
export async function retirarAnuncio(c: PoolClient, negocio: string, itemId: string, por: "rented" | "sold" | "hidden" | "equipo"): Promise<number> {
  // S-40 · Si lo saca el equipo, la que ya llegó a su hora se queda como está. Las demás se cancelan todas a la vez: un caso de ayuda no cambia lo que ve el negocio, y sigue abierto por dentro.
  const L = (await c.query<{ id: string }>(
    `select o.id::text from operations o
      where o.kind = 'visit' and o.business_id = $1 and o.details->>'item_id' = $2 and o.status = any($3::text[])
        and (not $4::boolean or o.status <> 'confirmed' or o.scheduled_at > now())
      order by o.id for update of o`, [negocio, itemId, VIVAS, por === "equipo"])).rows;
  return retirarVarias(c, L.map((x) => x.id), por);
}
/* Con sus filas ya bloqueadas. Todos sus cupos se bloquean antes de soltar el primero. */
async function retirarVarias(c: PoolClient, ids: string[], por: "rented" | "sold" | "hidden" | "equipo"): Promise<number> {
  const L: Op[] = [];
  for (const id of ids) { const o = await leer(c, "o.id = $1::bigint", [id]); if (o) L.push(o); }
  await filasCupo(c, L.flatMap(grupoVivo));
  for (const o of L) await retirarUna(c, o.id, grupoVivo(o), por);
  return L.length;
}
/* Lo que pasa con las visitas vivas de un anuncio que el equipo saca de la vista (o vuelve a mostrar): ocultar las cancela; solo pausar las deja en espera. */
export async function visitasDelAnuncio(c: PoolClient, negocio: string, itemId: string, ocultar: boolean, soloPausar: boolean): Promise<number> {
  return !ocultar ? seguirVisitas(c, negocio, itemId) : soloPausar ? pausarVisitas(c, negocio, itemId) : retirarAnuncio(c, negocio, itemId, "equipo");
}
async function retirarUna(c: PoolClient, id: string, grupos: string[], por: "rented" | "sold" | "hidden" | "equipo") {
  const equipo = por === "equipo";
  await c.query(`update operations set status = 'cancelled', cancelled_by = $3, cancelled_at = now(), cancel_reason = 'retirado', status_detail = $2, respond_by = null, updated_at = now() where id = $1::bigint`,
    [id, por === "rented" ? "rentada" : por === "sold" ? "vendida" : "retirada", equipo ? "system" : "business"]);
  await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [id]);
  await soltar(c, grupos);
  await ev(c, id, "vis_listing_gone", equipo ? "system" : "member", null, por === "rented" ? { es: "Se rentó antes de la visita", en: "It was rented before the visit" } : por === "sold" ? { es: "Se vendió antes de la visita", en: "It was sold before the visit" } : { es: "El anuncio se retiró", en: "The listing was withdrawn" });
}
/* Un aviso al negocio por anuncio, con cuántas solicitudes; nunca dice por qué: el motivo lo ve en su panel. */
async function avisarNegAnuncio(L: Op[], tpl: string) {
  const { avisarNegocio } = await import("./avisos");
  const G = new Map<string, { una: Op; n: number }>();
  for (const o of L) { const k = `${o.biz}|${o.det.item_id}`; G.set(k, { una: o, n: (G.get(k)?.n ?? 0) + 1 }); }
  for (const { una, n } of G.values()) await avisarNegocio(una.biz, tpl, { item: itemL(una), n: String(n) }, { href: `/panel/${una.biz}/hoy`, ref: ["visit", una.num] });
}
export async function avisarRetiradas(negocio?: string): Promise<number> {
  const L = (await db().query<{ num: string; id: string; por: string; caso: boolean }>(
    `select o.number as num, o.id::text, o.cancelled_by as por, exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved') as caso from operations o where o.kind = 'visit' and o.status = 'cancelled' and o.cancel_reason = 'retirado' and o.cancelled_at > now() - interval '2 days'${negocio ? " and o.business_id = $1" : ""}
        and not exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'vis_gone_sent') limit 200`, negocio ? [negocio] : [])).rows;
  let n = 0;
  const equipo: Op[] = [], fallo: unknown[] = [];
  for (const x of L) {
    // Con la visita tomada: la pantalla y el barrido a la vez mandan un solo aviso.
    const ok = await tx(async (c) => {
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.id]);
      return (await c.query(`insert into operation_events (operation_id, kind, actor) select $1::bigint, 'vis_gone_sent', 'system' where not exists (select 1 from operation_events where operation_id = $1::bigint and kind = 'vis_gone_sent')`, [x.id])).rowCount;
    });
    if (!ok) continue;
    const o = await leer(db(), "o.number = $1", [x.num]);
    if (o) { n++; if (x.por === "system") equipo.push(o); await avisarCliente(o, x.caso ? "vis_vendido_caso" : "vis_vendido").catch((e) => fallo.push(e)); }
  }
  await avisarNegAnuncio(equipo, "biz_vis_retiradas"); // aunque falle el aviso de una persona, el del negocio sale
  if (fallo.length) throw fallo[0];
  return n;
}
/* S-40 · «Solo pausar» y volver a mostrar: lo que pasó queda en cada visita viva dentro de la transacción del equipo; el aviso sale después (avisarPausas). */
const ULT_PAUSA = `(select e.kind from operation_events e where e.operation_id = o.id and e.kind in ('vis_pausa', 'vis_sigue') order by e.id desc limit 1)`;
export async function pausarVisitas(c: PoolClient, negocio: string, itemId: string): Promise<number> {
  // La que ya no tiene tiempo (2 horas o menos) no espera: se cancela de una vez, con un solo aviso.
  const ya = (await c.query<{ id: string }>(`select o.id::text from operations o where o.kind = 'visit' and o.business_id = $1 and o.details->>'item_id' = $2 and ${EN_PAUSA}
      and o.status = 'confirmed' and o.scheduled_at < now() + interval '2 hours' order by o.id for update of o`, [negocio, itemId])).rows;
  await retirarVarias(c, ya.map((x) => x.id), "equipo");
  return (await c.query(`insert into operation_events (operation_id, kind, actor) select o.id, 'vis_pausa', 'system' from operations o
      where o.kind = 'visit' and o.business_id = $1 and o.details->>'item_id' = $2 and ${EN_PAUSA} and coalesce(${ULT_PAUSA}, '') <> 'vis_pausa'`, [negocio, itemId])).rowCount ?? 0;
}
export async function seguirVisitas(c: PoolClient, negocio: string, itemId: string): Promise<number> {
  // El tiempo en pausa no le cuenta a nadie. Lo que contesta el negocio: los minutos con el local abierto que le quedaban al pausar, contados desde ahora (plazo_negocio, 0596; el minuto de más es el redondeo).
  // Lo que contesta la persona (otra hora): se corre lo que duró la pausa. Nunca pasa de una hora antes de la visita ni acorta lo que ya había.
  const VUELVE = `o.business_id = $1 and o.details->>'item_id' = $2 and o.respond_by is not null and ${ULT_PAUSA} = 'vis_pausa'`;
  const PAUSA = `(select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'vis_pausa')`;
  await c.query(`update operations o set respond_by = greatest(o.respond_by, (select z.vence from plazo_negocio(o.business_id, ${PAUSA}, 1, o.respond_by, null, true) q,
        lateral plazo_negocio(o.business_id, now(), q.abiertos_min + 1, o.scheduled_at - interval '1 hour', null, true) z)), updated_at = now() where o.kind = 'visit' and ${VUELVE} and o.status = 'pending'`, [negocio, itemId]);
  await c.query(`update operations o set respond_by = greatest(o.respond_by, least(o.respond_by + (now() - ${PAUSA}), o.scheduled_at - interval '1 hour')), updated_at = now() where o.kind = 'visit' and ${VUELVE} and o.status = 'change_proposed'`, [negocio, itemId]);
  return (await c.query(`insert into operation_events (operation_id, kind, actor) select o.id, 'vis_sigue', 'system' from operations o
      where o.kind = 'visit' and o.business_id = $1 and o.details->>'item_id' = $2 and o.status = any($3::text[]) and not ${EN_PAUSA} and ${ULT_PAUSA} = 'vis_pausa'`, [negocio, itemId, VIVAS])).rowCount ?? 0;
}
export async function avisarPausas(negocio?: string): Promise<number> {
  const L = (await db().query<{ num: string; id: string; k: string; e: string }>(
    // Parte de los eventos (índice parcial operation_events_pausa_idx), no de todas las visitas vivas: casi siempre no hay ninguno.
    `select o.number as num, o.id::text, u.kind as k, u.id::text as e from operation_events u join operations o on o.id = u.operation_id
      where u.kind in ('vis_pausa', 'vis_sigue') and u.at > now() - interval '2 days' and o.status = any($1::text[]) and ($2::text is null or o.business_id = $2)
        and not exists (select 1 from operation_events z where z.operation_id = o.id and z.kind in ('vis_pausa', 'vis_sigue') and z.id > u.id)
        and not exists (select 1 from operation_events s where s.operation_id = o.id and s.kind = u.kind || '_sent' and s.id > u.id) limit 200`, [VIVAS, negocio ?? null])).rows;
  const van: Record<string, Op[]> = { vis_pausa: [], vis_sigue: [] }, fallo: unknown[] = [];
  for (const x of L) {
    const ok = await db().query(`insert into operation_events (operation_id, kind, actor) select $1::bigint, $2::text, 'system' where not exists (select 1 from operation_events where operation_id = $1::bigint and kind = $2::text and id > $3::bigint)`, [x.id, `${x.k}_sent`, x.e]);
    const o = ok.rowCount ? await leer(db(), "o.number = $1", [x.num]) : null;
    if (!o) continue;
    van[x.k]!.push(o);
    if (x.k === "vis_pausa") await avisarCliente(o, "vis_pausa").catch((e) => fallo.push(e));
    else { const d = o.status === "confirmed" ? await direccionCliente(db(), o) : null; await avisarCliente(o, "vis_sigue", { dir: d ? { es: ` Dirección: ${d}.`, en: ` Address: ${d}.` } : "" }).catch((e) => fallo.push(e)); }
  }
  await avisarNegAnuncio(van.vis_pausa!, "biz_vis_pausa");
  await avisarNegAnuncio(van.vis_sigue!, "biz_vis_sigue");
  if (fallo.length) throw fallo[0];
  return L.length;
}
/* Cuántas visitas esperan por anuncio en pausa (Super Admin › el negocio): con alguna, el equipo puede ocultarlo del todo sin volver a mostrarlo. */
export async function enEspera(negocio: string): Promise<Record<string, number>> {
  const r = (await db().query<{ id: string; n: number }>(`select o.details->>'item_id' as id, count(*)::int as n from operations o where o.kind = 'visit' and o.business_id = $1 and ${EN_PAUSA} group by 1`, [negocio])).rows;
  return Object.fromEntries(r.map((x) => [x.id, x.n]));
}

/* ── Horas de prueba de manejo «cualquier carro»: el patrón semanal del dealer → grupos de un día sin carro, 14 días adelante. Lo que ya no
   va se cancela si nadie la pidió (las pedidas siguen). ── */
export type PatronPrueba = { dow: number; min: number; on: boolean };
export async function horasPrueba(c: Q, negocio: string) {
  const s = (await c.query<{ city: string; vp: PatronPrueba[] | null; cupo: number; hoy: string; ahora: number }>(
    `select b.city_id as city, s.test_pattern as vp, s.test_cupo as cupo, (now() at time zone ci.timezone)::date::text as hoy,
            (extract(hour from now() at time zone ci.timezone) * 60 + extract(minute from now() at time zone ci.timezone))::int as ahora
       from dealer_settings s join businesses b on b.id = s.business_id join cities ci on ci.id = b.city_id where s.business_id = $1 and b.status = 'active'`, [negocio])).rows[0];
  if (!s) return;
  const quiero = (await c.query<{ dia: string; min: number }>(
    `with pat as (select (e->>'dow')::int as dow, (e->>'min')::int as min from jsonb_array_elements($1::jsonb) e where coalesce((e->>'on')::boolean, true))
     select d::date::text as dia, pat.min from generate_series($2::date, $2::date + 13, interval '1 day') d join pat on pat.dow = extract(dow from d)::int
      where d::date > $2::date or pat.min > $3 + 60 order by 1, 2`, [JSON.stringify(s.vp ?? []), s.hoy, s.ahora])).rows;
  const hay = (await c.query<{ id: string; dia: string; min: number; ocup: number }>(
    `select id::text, starts_on::text as dia, start_min as min, seats_booked + seats_outside as ocup from class_groups
      where business_id = $1 and item_id is null and purpose = 'prueba' and status in ('open', 'started') and starts_on >= $2::date`, [negocio, s.hoy])).rows;
  const k = (d: string, m: number) => `${d}|${m}`, Qs = new Set(quiero.map((x) => k(x.dia, x.min))), Hs = new Set(hay.map((x) => k(x.dia, x.min)));
  const fuera = hay.filter((x) => !Qs.has(k(x.dia, x.min)) && x.ocup === 0).map((x) => x.id);
  if (fuera.length) await c.query(`update class_groups set status = 'cancelled', cancel_reason = 'Ya no hay prueba a esa hora', updated_at = now() where id = any($1::bigint[])`, [fuera]);
  for (const x of quiero.filter((z) => !Hs.has(k(z.dia, z.min))))
    await c.query(
      `insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, dows, start_min, dur_min, seats_total, purpose)
       select $1, $2, null, jsonb_build_object('es', 'Prueba · ' || (array['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'])[extract(dow from $3::date)::int + 1], 'en', 'Test drive · ' || (array['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])[extract(dow from $3::date)::int + 1]),
              $3::date, $3::date, '{}'::smallint[], $4, 30, $5, 'prueba'
        where not exists (select 1 from class_groups where business_id = $1 and item_id is null and purpose = 'prueba' and status <> 'cancelled' and starts_on = $3::date and start_min = $4)`,
      [negocio, s.city, x.dia, x.min, s.cupo]);
  await c.query(`update class_groups set seats_total = $2, updated_at = now() where business_id = $1 and item_id is null and purpose = 'prueba' and status = 'open' and seats_total <> $2 and seats_booked + seats_outside <= $2`, [negocio, s.cupo]);
}

/* S-58 · La licencia que dejó de valer con pruebas de manejo ya confirmadas: siguen, y se avisa una vez al cliente y al negocio; al volver, otra vez al cliente. Marcar y avisar van aparte,
   como en lib/cita-licencia.ts: si el proceso se corta, el aviso sale en la siguiente vuelta (la marca de entregado dice lo que ya salió). */
export async function avisarSinLicencia(): Promise<number> {
  await db().query(`update operations x set details = (x.details - 'dealer_con_lic') || jsonb_build_object('dealer_sin_lic', ${MARCA_AHORA}), updated_at = now()
     from (select o.id from operations o where o.kind = 'visit' and o.status = 'confirmed' and o.scheduled_at > now() and not o.details ? 'dealer_sin_lic' and ${SIN_LICENCIA} and not ${EN_PAUSA} order by o.id limit 500 for update of o skip locked) s where x.id = s.id and x.kind = 'visit'`);
  await db().query(`update operations x set details = (x.details - 'dealer_sin_lic') || jsonb_build_object('dealer_con_lic', ${MARCA_AHORA}), updated_at = now()
     from (select o.id from operations o where o.kind = 'visit' and o.status = 'confirmed' and o.scheduled_at > now() and o.details ? 'dealer_sin_lic' and not ${SIN_LICENCIA} order by o.id limit 500 for update of o skip locked) s where x.id = s.id and x.kind = 'visit'`);
  const L = (await db().query<{ num: string; tpl: "vis_lic_vencida" | "vis_lic_renovada"; marca: string }>(
    `with c as (select o.id, o.number, o.user_id, case when o.details ? 'dealer_sin_lic' then 'vis_lic_vencida' else 'vis_lic_renovada' end as tpl, coalesce(o.details->>'dealer_sin_lic', o.details->>'dealer_con_lic') as marca
                  from operations o where o.kind = 'visit' and o.status = 'confirmed' and o.scheduled_at > now() and (o.details ? 'dealer_sin_lic' or o.details ? 'dealer_con_lic') and not ${EN_PAUSA})
     select c.number as num, c.tpl, c.marca from c where not exists (select 1 from notif_once n where n.key = c.tpl || ':' || c.id || ':' || c.marca || ':' || c.user_id) order by c.id limit 300`)).rows;
  const { avisar, avisarNegocio } = await import("./avisos"), B = new (await import("./barrido-uno")).Fallos("visitasLicencia");
  await B.cada(L, (x) => `solicitud ${x.num}`, async (x) => {
    const o = await leer(db(), "o.number = $1", [x.num]);
    if (!o) return;
    // Primero el negocio: si el suyo no queda, se repite todo en la siguiente vuelta (la marca de cada uno evita el doble).
    if (x.tpl === "vis_lic_vencida" && await avisarNegocio(o.biz, "biz_vis_lic", { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: o.num, cuando: cuandoL(o) },
      { href: `/panel/${o.biz}/hoy?det=vis:${o.num}`, ref: ["visit", o.num], unaVez: `biz_vis_lic:${o.id}:${x.marca}` }) === false) throw new Error("el aviso al negocio no quedó (se reintenta en la siguiente corrida)");
    if (await avisar(o.uid, x.tpl, { negocio: o.negocio, num: o.num, cuando: cuandoL(o) }, { href: `/vis/${o.num}`, ref: ["visit", o.num], unaVez: `${x.tpl}:${o.id}:${x.marca}` }) === false) throw new Error("el aviso no quedó (se reintenta en la siguiente corrida)");
  });
  B.fin();
  return L.length;
}

/* ── El barrido (cada minuto) ── */
/* El recordatorio de la hora que tiene ahora ya salió. */
const YA_REC = (op: string) => `exists (select 1 from operation_events e where e.operation_id = ${op} and e.kind = 'vis_remind'
        and e.id > coalesce((select max(z.id) from operation_events z where z.operation_id = ${op} and z.kind in ('alt_accepted', 'vis_cambio')), 0))`;
export async function barrerVisitas(f: { negocio?: string; userId?: string; numero?: string } = {}): Promise<number> {
  const w: string[] = [], a: unknown[] = [];
  if (f.negocio) { a.push(f.negocio); w.push(`o.business_id = $${a.length}`); }
  if (f.userId) { a.push(f.userId); w.push(`o.user_id = $${a.length}::uuid`); }
  if (f.numero) { a.push(f.numero); w.push(`o.number = $${a.length}`); }
  const y = w.length ? ` and ${w.join(" and ")}` : "";
  let n = 0;
  // 0. S-40 · En espera por una pausa del equipo y ya no hay tiempo (venció su plazo o faltan 2 horas): se cancela sin culpa, con el aviso del paso 4.
  const E = (await db().query<{ num: string }>(`select o.number as num from operations o where o.kind = 'visit' and ${EN_PAUSA} and (o.respond_by < now() or (o.status = 'confirmed' and o.scheduled_at < now() + interval '2 hours'))
      and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3) limit 200`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null])).rows;
  for (const p of E) {
    const o0 = await leer(db(), "o.number = $1", [p.num]);
    if (o0) n += await tx(async (c) => {
      await candadosHora(c, o0);
      await candadoAnuncio(c, o0.biz, o0.det.item_id);
      const o = await leer(c, "o.number = $1", [p.num], true);
      if (!o?.pausa) return 0;
      await retirarUna(c, o.id, grupoVivo(o), "equipo");
      return 1;
    });
  }
  // 1. Sin respuesta a tiempo → SIN RESPUESTA (la hora vuelve a estar libre). Otra hora sin respuesta → cancelada.
  const P = (await db().query<{ num: string }>(`select o.number as num from operations o where o.kind = 'visit' and o.status in ('pending', 'change_proposed') and o.respond_by < now()${y} limit 200`, a)).rows;
  for (const p of P) {
    const o0 = await leer(db(), "o.number = $1", [p.num]);
    if (!o0) continue;
    const o = await tx(async (c) => {
      await candadosHora(c, o0);
      const o = await leer(c, "o.number = $1", [p.num], true);
      if (!o || !["pending", "change_proposed"].includes(o.status)) return null;
      const alt = o.status === "change_proposed";
      await c.query(alt
        ? `update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'alt_vencida', respond_by = null, updated_at = now() where id = $1::bigint`
        : `update operations set status = 'expired', status_detail = 'sin_respuesta', respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      if (alt) await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await soltar(c, grupoVivo(o));
      await ev(c, o.id, "vis_exp", "system", null, o.sinLic ? { es: "El negocio no podía confirmar: su licencia no está al día", en: "The business could not confirm: its license is not current" } : alt ? { es: "No respondió a la otra hora", en: "No answer to the other time" } : { es: "El negocio no contestó a tiempo", en: "The business did not reply in time" });
      if (!alt && o.det.rubro === "inm") await (await import("./vivienda-senales")).mirarSenales(c, o.biz, o.city);
      return o;
    });
    if (!o) continue;
    n++;
    if (o.sinLic) { await avisarCliente(o, "vis_lic_fin"); if (o.status !== "pending") await avisarNeg(o, "biz_vis_lic_fin"); } // S-58 · no fue que nadie contestara: no se podía
    else if (o.status === "pending") await avisarCliente(o, "vis_exp");
    // «Otra hora» que no contestó: se cancela y se avisa a los dos, una vez (solo quien la cancela avisa; otra pasada ya no la ve).
    else { await avisarCliente(o, "vis_alt_fin"); await avisarNeg(o, "biz_vis_alt_fin"); }
  }
  // 1b. La otra hora que se le propuso a una confirmada y nadie contestó: se cierra y se suelta solo su cupo. La visita sigue a su hora.
  const V = (await db().query<{ num: string }>(`select o.number as num from change_proposals p join operations o on o.id = p.operation_id
      where p.side = 'business' and p.status = 'open' and p.respond_by < now() and o.kind = 'visit' and o.status = 'confirmed'
        and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3) limit 200`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null])).rows;
  for (const p of V) {
    const o0 = await leer(db(), "o.number = $1", [p.num]);
    if (!o0) continue;
    const o = await tx(async (c) => {
      await candadosHora(c, o0);
      const o = await leer(c, "o.number = $1", [p.num], true);
      if (o?.status !== "confirmed" || !(await propuestaViva(c, o))?.vencida || !(await cerrarOtra(c, o, "expired"))) return null;
      await ev(c, o.id, "vis_alt_exp", "system", null, { es: "No contestó la otra hora; la visita sigue a su hora", en: "No answer to the other time; the visit keeps its time" });
      return o;
    });
    if (o) { n++; await avisarNeg(o, "biz_vis_prop_fin"); }
  }
  // 2. «Pasó»: si nadie marca, a las 24 h de la hora se da por pasada y se abre la reseña.
  const D = (await db().query<{ num: string; id: string }>(
    `update operations o set status = 'done', done_at = now(), status_detail = 'sin_marcar', updated_at = now() where o.kind = 'visit' and o.status = 'confirmed' and o.scheduled_at < now() - make_interval(hours => ${cfgSql("vis_paso_h")})
        and not exists (select 1 from change_proposals p where p.operation_id = o.id and p.status = 'open')${y}
     returning o.number as num, o.id::text`, a)).rows;
  for (const d of D) {
    await db().query(`insert into operation_events (operation_id, kind, actor) values ($1::bigint, 'vis_done', 'system')`, [d.id]);
    const o = await leer(db(), "o.number = $1", [d.num]);
    if (o) await avisarCliente(o, "vis_resena");
  }
  n += D.length;
  // 3. Recordatorio: 2 horas antes, una sola vez por hora (si después aceptó otra hora, esa lleva el suyo).
  const R = (await db().query<{ num: string; id: string }>(
    `select o.number as num, o.id::text from operations o where o.kind = 'visit' and o.status = 'confirmed' and o.scheduled_at between now() and now() + interval '2 hours' and not ${EN_PAUSA}
        and not ${YA_REC("o.id")}${y} limit 200`, a)).rows;
  for (const r of R) {
    const ok = await db().query(`insert into operation_events (operation_id, kind, actor) select $1::bigint, 'vis_remind', 'system' where not ${YA_REC("$1::bigint")}`, [r.id]);
    const o = ok.rowCount ? await leer(db(), "o.number = $1", [r.num]) : null;
    if (o) { const d = await direccionCliente(db(), o); await avisarCliente(o, "vis_recordatorio", { dir: d ? ` ${d}.` : "" }); }
  }
  if (f.userId || f.numero) return n;
  // 4. Los avisos de «ya no está disponible» que no salieron.
  n += await avisarRetiradas(f.negocio);
  n += await avisarPausas(f.negocio);
  // 5. Horas de prueba de manejo: las pasadas se cierran; las de 14 días adelante se rehacen.
  await db().query(`update class_groups g set status = 'finished', updated_at = now() from cities c where c.id = g.city_id and g.purpose = 'prueba' and g.status in ('open', 'started') and g.starts_on < (now() at time zone c.timezone)::date`);
  const T = (await db().query<{ id: string }>(
    `select s.business_id as id from dealer_settings s join businesses b on b.id = s.business_id join cities ci on ci.id = b.city_id
      where b.status = 'active' and jsonb_array_length(s.test_pattern) > 0${f.negocio ? " and s.business_id = $1" : ""}
        and coalesce((select max(g.starts_on) from class_groups g where g.business_id = s.business_id and g.purpose = 'prueba' and g.status <> 'cancelled'), '1900-01-01'::date) < (now() at time zone ci.timezone)::date + 13
      limit 50`, f.negocio ? [f.negocio] : [])).rows;
  for (const t of T) await horasPrueba(db(), t.id);
  // 6. Lo privado se borra a los 30 días de cerrar: la nota y la dirección de la prueba en casa.
  await db().query(`update operations set customer_note = null, updated_at = now() where kind = 'visit' and customer_note is not null and status in ('done', 'cancelled', 'expired', 'declined')
                      and coalesce(done_at, cancelled_at, updated_at) < now() - make_interval(days => ${cfgSql("vis_purga_dias")}) and not vivienda_retenida(business_id, user_id)`);
  await qAcceso({ sistema: "barrido-visitas" }, `update op_private p set note_enc = null, purge_at = now() from operations o where o.id = p.operation_id and o.kind = 'visit' and p.reason = 'casa' and p.note_enc is not null
                      and o.status in ('done', 'cancelled', 'expired', 'declined') and coalesce(o.done_at, o.cancelled_at, o.updated_at) < now() - make_interval(days => ${cfgSql("vis_purga_dias")}) and not vivienda_retenida(o.business_id, o.user_id)`);
  return n;
}

/* ── Vistas ── */
export type VisVista = {
  numero: string; estado: string; detalle: string | null; rubro: RubroVis; que: QueVis; item: Bi; itemId: string; sub: Bi; dia: string; min: number; alt: { dia: string; min: number } | null; altHasta: Limite | null; // confirmada con otra hora propuesta: hasta cuándo se contesta
  copia: CopiaVis & { papers: Bi | null; ssnReq: boolean | null }; zona: string; direccion: string | null; sinLocal: boolean /* el negocio trabaja sin local a la calle: el lugar se acuerda (AUT-50) */; enCasa: boolean; licencia: boolean; trade: TradeIn | null; nota: string | null;
  negocio: { id: string; nombre: string; foto: string | null; telefono: string | null }; cancelo: string | null; motivoNeg: string | null; rechazo: MotivoInm | null; enviada: string; vence: string | null; resena: boolean; enPausa: boolean; // S-40 · en espera: el equipo pausó el anuncio
  pasos: { k: string; t: Bi; hecho: boolean }[];
  cambio: { no: Bi | null } | null; // AUT-53 · «Cambiar la hora»: si no se puede, por qué; null: no toca (ya llegó la hora, en espera o cerrada)
  // 4if · Ayuda: se pide cuando pasó (o, confirmada, ya llegó la hora) y hasta 7 días después; una por visita.
  ayuda: { puede: boolean; hay: boolean; abierta: boolean; h: number }; // h: las horas que tendría el negocio para responder si se pide ahora (plazo_ayuda)
};
function copiaDe(det: Record<string, any>): VisVista["copia"] {
  return { rent: det.rent_cents ?? null, dep: det.deposit_cents ?? 0, appFee: det.app_fee_cents ?? 0, fees: det.fees ?? [], moveIn: det.move_in_cents ?? null, price: det.price_cents ?? null,
    cuota: det.est_cuota_cents ?? null, downPct: det.est_down_pct ?? null, puerta: det.puerta ?? null, est: det.est_payment ?? null, bhph: det.bhph ?? null, titulo: det.title ?? null,
    miles: det.miles ?? null, year: det.year ?? null, svcCents: det.svc_cents ?? null, papers: det.papers ?? null, ssnReq: det.ssn_req ?? null };
}
async function vista(o: Op, cliente: boolean): Promise<VisVista> {
  const x = (await db().query<{ foto: string | null; phone: string | null; vence: string | null; cxr: string | null; mn: string | null; altHasta: Limite | null; nota: string | null; resena: boolean; ay: boolean; abierta: boolean; puedeAy: boolean; ayH: number; falta: boolean; sinLocal: boolean }>(
    `select o.scheduled_at > now() as falta, (b.works_from_home or b.address is null) as "sinLocal", ${FOTO_NEG("b")} as foto, b.phone,
            o.respond_by::text as vence, o.cancel_reason as cxr, o.details->>'motivoNeg' as mn, o.customer_note as nota,
            (select ${LIMITE_SQL("p.respond_by", "$2")} from change_proposals p where p.operation_id = o.id and p.side = 'business' and p.status = 'open' and o.status = 'confirmed' order by p.id desc limit 1) as "altHasta",
            exists (select 1 from reviews r where r.operation_id = o.id) as resena,
            exists (select 1 from help_requests h where h.operation_id = o.id) as ay, exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved') as abierta, ${AYUDA_HORAS_AHORA("o.business_id")} as "ayH",
            (o.status = 'done' or (o.status = 'confirmed' and o.scheduled_at <= now() + interval '15 minutes')) and coalesce(o.done_at, o.updated_at) > now() - interval '7 days' as "puedeAy"
       from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint`, [o.id, o.tz])).rows[0]!;
  const conf = o.status === "confirmed" || (o.status === "done" && o.detail !== "noshow");
  const cambio = cliente && ["pending", "confirmed"].includes(o.status) && x.falta && !o.pausa ? { no: await frenoCambio(db(), o) } : null;
  // La dirección exacta de una propiedad: SOLO confirmada o pasada (§3, §6 #15). Antes, la zona.
  const direccion = cliente && conf ? await direccionCliente(db(), o) : !cliente && queDe(o) !== "visita" && !o.det.at_home ? await direccionCliente(db(), o) : null;
  return {
    numero: o.num, estado: o.status, detalle: o.detail, rubro: o.det.rubro as RubroVis, que: queDe(o), item: o.det.item as Bi, itemId: String(o.det.item_id), sub: (o.det.sub as Bi) ?? { es: "", en: "" }, dia: String(o.det.dia), min: Number(o.det.min),
    alt: ["change_proposed", "confirmed"].includes(o.status) && o.det.alt ? (o.det.alt as { dia: string; min: number }) : null, altHasta: x.altHasta, copia: copiaDe(o.det), zona: `${o.det.ciudad ?? ""}${o.det.zip ? ` · ${o.det.zip}` : ""}`,
    direccion, sinLocal: x.sinLocal, enCasa: !!o.det.at_home, licencia: !!o.det.has_license, trade: (o.det.trade_in as TradeIn) ?? null, nota: x.nota,
    negocio: { id: o.biz, nombre: o.negocio, foto: x.foto, telefono: x.phone }, cancelo: x.cxr, motivoNeg: x.mn, rechazo: (o.det.rechazo as MotivoInm | undefined) ?? null, enviada: o.sent, vence: x.vence, resena: x.resena, enPausa: o.pausa,
    cambio, ayuda: { puede: cliente && x.puedeAy && !x.ay, hay: cliente && x.ay, abierta: cliente && x.abierta, h: x.ayH },
    pasos: [{ k: "enviada", t: { es: "Enviada", en: "Sent" }, hecho: true }, { k: "confirmada", t: { es: "Confirmada", en: "Confirmed" }, hecho: conf },
      { k: "paso", t: QUE[queDe(o)].paso, hecho: o.status === "done" && o.detail !== "noshow" }],
  };
}
export async function visVista(userId: string, numero: string): Promise<VisVista | null> {
  if (!NUM_P.test(numero)) return null;
  await barrerVisitas({ userId, numero });
  const o = await leer(db(), "o.user_id = $1 and o.number = $2", [userId, numero]);
  return o ? vista(o, true) : null;
}

/* Panel › Hoy y Visitas. */
export type FilaVis = { numero: string; estado: string; detalle: string | null; cliente: string; que: QueVis; item: Bi; itemId: string; dia: string; min: number; vence: string | null; enCasa: boolean;
  alt: { dia: string; min: number } | null; trade: TradeIn | null; enviada: string; hoy: boolean; yaPaso: boolean; enPausa: boolean };
/* S-42 · El carro a cambio llega al negocio con la visita viva y hasta vis_purga_dias de cerrarse, como la nota (sin la fecha del cierre, no); nunca a la vista del
   equipo (tradeNeg). La fecha no sale de updated_at: borrar la nota la mueve. */
const TRADE_SQL = `case when o.status in ('pending', 'change_proposed', 'confirmed')
      or coalesce(o.done_at, o.cancelled_at, case when o.status = 'declined' then o.answered_at end, (select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'vis_exp'))
         > now() - make_interval(days => ${cfgSql("vis_purga_dias")}) then o.details->'trade_in' end`;
const tradeNeg = (t: TradeIn | null) => (soloLectura() ? null : t ?? null);
const FILA = `select /* pantalla */ o.number as numero, o.status as estado, o.status_detail as detalle, coalesce(nullif(u.first_name, ''), 'Cliente') as cliente, o.details->>'what' as que, o.details->'item' as item,
                     o.details->>'item_id' as "itemId", o.details->>'dia' as dia, (o.details->>'min')::int as min, o.respond_by::text as vence, coalesce((o.details->>'at_home')::boolean, false) as "enCasa",
                     case when o.status in ('change_proposed', 'confirmed') then nullif(o.details->'alt', 'null'::jsonb) end as alt, ${TRADE_SQL} as trade, o.sent_at::text as enviada, (o.scheduled_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date as hoy, o.scheduled_at <= now() + interval '15 minutes' as "yaPaso", ${EN_PAUSA} as "enPausa"
                from operations o join users u on u.id = o.user_id and o.kind = 'visit' join cities c on c.id = o.city_id`;
export type VisPanel = { esperan: FilaVis[]; hoy: FilaVis[]; proximas: FilaVis[]; pasadas: FilaVis[]; porItem: { id: string; item: Bi; vivas: number; total: number }[] };
export async function visPanel(negocio: string): Promise<VisPanel> {
  await barrerVisitas({ negocio });
  const F = (await db().query<FilaVis>(`${FILA} where o.business_id = $1 and o.kind = 'visit' and o.status in ('pending', 'change_proposed', 'confirmed') order by o.scheduled_at limit 300`, [negocio])).rows.map((x) => ({ ...x, trade: tradeNeg(x.trade) }));
  const P = (await db().query<FilaVis>(`${FILA} where o.business_id = $1 and o.kind = 'visit' and o.status not in ('pending', 'change_proposed', 'confirmed') and not ${YA_ERA_DE_OTRO()} order by o.id desc limit 40`, [negocio])).rows.map((x) => ({ ...x, trade: tradeNeg(x.trade) }));
  const I = (await db().query<{ id: string; item: Bi; vivas: number; total: number }>(
    `select o.details->>'item_id' as id, (array_agg(o.details->'item' order by o.id desc))[1] as item, count(*) filter (where o.status = any($2::text[]))::int as vivas, count(*)::int as total
       from operations o where o.business_id = $1 and o.kind = 'visit' and o.sent_at > now() - interval '90 days' group by o.details->>'item_id' order by 3 desc, 4 desc limit 60`, [negocio, VIVAS])).rows;
  return { esperan: F.filter((x) => x.estado !== "confirmed"), hoy: F.filter((x) => x.estado === "confirmed" && (x.hoy || x.yaPaso)), proximas: F.filter((x) => x.estado === "confirmed" && !x.hoy && !x.yaPaso), pasadas: P, porItem: I };
}
/* El detalle en el panel: la dirección del cliente (prueba en casa) SOLO confirmada, y cada vista queda en la auditoría. */
export type VisDetalle = VisVista & { cliente: string; casa: { calle: string; zip: string } | null; casaOculta: boolean; tel: string | null; historial: { at: string; kind: string; note: Bi | null }[]; otras: HoraVis[]; otraNo: Bi | null; yaPaso: boolean };
export async function visDetalle(negocio: string, numero: string, actorId: string): Promise<VisDetalle | null> {
  if (!NUM_P.test(numero)) return null;
  await barrerVisitas({ numero });
  if (await yaEraDeOtro(negocio, numero)) return null;
  const o = await leer(db(), "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o) return null;
  const v = await vista(o, false);
  let casa: VisDetalle["casa"] = null;
  const confirmada = o.status === "confirmed"; // la misma regla que las citas a domicilio: con la prueba confirmada; cuando termina, ya no
  if (o.det.at_home && confirmada) {
    const r = (await qAcceso<{ enc: Buffer | null }>({ negocio },
      `select p.note_enc as enc from op_private p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.reason = 'casa' and o.business_id = $2 and o.kind = 'visit' and o.status in ('confirmed', 'done') and not ${EN_PAUSA}`, [o.id, negocio])).rows[0];
    const t = r && !soloLectura() ? descifrar(r.enc) : null; // 9n-23 · la dirección de la casa no se abre en la vista del equipo
    if (t) {
      try { casa = JSON.parse(t) as { calle: string; zip: string }; } catch { casa = null; }
      await db().query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'vis.ver_direccion', 'operation', $2, $3, null, null)`, [actorId, o.num, o.city]);
    }
  }
  // AUT-48 · Precalificación y oferta son una llamada: el teléfono de su cuenta sale SOLO con la solicitud confirmada, como en las citas; nunca antes, después, en espera ni en la vista del equipo.
  let tel: string | null = null;
  if (soloLlamada(queDe(o)) && confirmada && !o.pausa && !soloLectura()) {
    tel = (await db().query<{ tel: string | null }>(`select case when ${VE_TELEFONO("o")} then u.phone end as tel from operations o join users u on u.id = o.user_id where o.id = $1::bigint and o.business_id = $2 and o.kind = 'visit' and o.status = 'confirmed' and u.phone_verified_at is not null`, [o.id, negocio])).rows[0]?.tel ?? null;
    if (tel) await db().query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'vis.ver_telefono', 'operation', $2, $3, null, null)`, [actorId, o.num, o.city]);
  }
  const historial = (await db().query<{ at: string; kind: string; note: Bi | null }>(`select at::text, kind, note from operation_events where operation_id = $1::bigint order by operation_events.at, id`, [o.id])).rows;
  const otras = ((await horasVisNegocio(negocio, numero)) ?? []).slice(0, 24), otraNo = o.status === "confirmed" ? await frenoOtra(db(), o) : null;
  const u = (await db().query<{ ok: boolean; trade: TradeIn | null }>(`select o.scheduled_at <= now() + interval '15 minutes' as ok, ${TRADE_SQL} as trade from operations o where o.id = $1::bigint`, [o.id])).rows[0], yaPaso = !!u?.ok;
  return { ...v, trade: tradeNeg(u?.trade ?? null), nota: soloLectura() ? null : v.nota, cliente: o.cliente ?? "Cliente", casa, tel, casaOculta: !!o.det.at_home && !casa && ["pending", "change_proposed", "confirmed"].includes(o.status), historial, otras, otraNo, yaPaso };
}
