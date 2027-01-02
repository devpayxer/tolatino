import "server-only";
import { yaEraDeOtro } from "./de-quien";
import { soloCobros, type VarsNegocio } from "./aviso-dinero";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { VE_LA_CASA } from "./lugar-pedido";
import { FOTO_NEG } from "./foto-se-ve";
import { CONTROL_OK, CON_PRECIO_CATALOGO, DE_LA_OPERACION } from "./visible-publico";
import { cfgSql, valores } from "./config";
import { condicionesVistas, type CondDep } from "./deporte-comun";
import { puertaInsc } from "./puerta-insc";
import type { Cierre } from "./puerta-insc-comun";
import { edadNoCabe } from "./ninos-edad";
import { pausaPorEstafa } from "./ayuda-estafa";
import { negocioSeFue, sinParte, textoParte, textoParteFuera } from "./partes-vivas";
import type { Pool, PoolClient } from "pg";
import { cobrarOperacion, comision, devolucionesDe, devolverAlCancelar, registrarRetencion, soltarOtroMonto, soltarRetencion, type Retenida } from "./cobros";
import { cobrarYDecir, porDecir, solicitudDe } from "./cobro-dicho";
import { guardia } from "./guardia-retencion";
import { alNoRetener, pagoDicho } from "./deposito-comun";
import { cargoVisto, montoVisto } from "./monto-visto";
import { contar, dineroAlCancelar, dineroAlCancelarCliente, dineroAlNegocio, faltaCobros, sinDevoluciones, soltadaO, vistaSoltada, type DevCancelar, type DevCuenta, type SoltadaVista } from "./devolucion-cancelar";
import { sinCobro } from "./encendido-pendiente";
import { TIPO_SQL } from "./tipo-negocio";
import { db, tx } from "./db";
import { AHORA_PIDE } from "./cuenta-activa";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { alCancelarInsc, etiquetaGrupo, fechaCorta, horaInsc, KINDS_INSC, rubroInsc, sumarDiasI, TUTOR, usdI, yaEmpezo, type Bi, type KindInsc, type RubroInsc } from "./inscripciones-comun";
import { esCuidado, kindNinosDe, type KindNinos, pideEscuela } from "./ninos-comun";
import { negocioNoRecibeNinos, noRecibeNinos } from "./ninos";
import { soloLectura } from "./vista-equipo";
import { OPERACION_DELICADA } from "./operacion-delicada";
import { guardarNino, guardarNotaFe, limpiarNino } from "./ninos-privado";
import { kindFeDe } from "./fe-comun";
import { FRANJAS, taparNumeros } from "./visitas-inm-comun";
import { pasarela } from "./pagos/pasarela";
import { bancoPide } from "./pagos/verificacion";
import { precioCambio } from "./total-servicio";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* Inscribirse en un curso, programa o membresía (Fase 4 · 4ee · fase4-edu-ninos-deporte.md §3 y §4ee · neg-edu-flow.js).
   - Una inscripción es una operación `enrollment` (I-4101…). Lo que importa se COPIA al enviar (precio, matrícula, plan, certificado,
     contrato y lo que cuesta salirse, el grupo y su inicio): si el negocio cambia la herramienta después, lo enviado no cambia.
   - DINERO: en la app solo pasa la MATRÍCULA de un `curso` (si el negocio cobra con tarjeta): se RETIENE al enviar y se COBRA al
     confirmar. Mensualidad, semana, clase, hora, el resto del curso y el plan de pagos se pagan en el lugar. Ningún cobro fuera de
     sesión (guardián soloMatriculaEnLaApp). Sin respuesta, «No hay cupo» u «otro grupo» que no aceptas → se libera completo.
     Cancelar antes de empezar → devolución completa; después → la matrícula no se devuelve. El grupo no abre o el negocio cancela →
     devolución completa a todos, siempre.
   - CUPO: el grupo (class_groups.seats_booked) o la banda de edad (care_openings.openings) se mueve aquí y solo aquí, con el candado
     `insc:{negocio}` (la última plaza no se da dos veces; la base tampoco deja pasarse). Una oferta de la lista de espera aparta el cupo insc_oferta_h horas (Configuración).
   - NIÑOS: con «Para mi hijo o hija» los datos del niño van cifrados por lib/ninos-privado.ts; nunca en avisos (guardián avisoNinosNeutro).
     Terapias y familia: avisos sin el nombre del servicio. */
type Q = Pool | PoolClient;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
export const NUM_I = /^I-\d{1,10}$/;
/* Un servicio de Iglesias que es consejería, capellanía, oración o recuperación se pide en la app aunque no lleve fecha (pideFe). Lo reservado no depende de esto: lo es toda solicitud de Iglesias. */
const NEUTRO_FE = /consejer|counsel|capell|chaplain|oraci[oó]n|prayer|recuperaci|recovery|duelo|grief/i;
const VIVAS = ["pending", "change_proposed", "confirmed"];
const no = (es: string, en: string, extra?: Record<string, true>) => ({ ok: false as const, msg: { es, en } as Bi, ...extra });
export type Para = "yo" | "hijo" | "otro";
export type Nivel = "cero" | "algo" | "medio";
const NIVELES: Nivel[] = ["cero", "algo", "medio"];
const limpio = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "");

/* ── El negocio y el servicio ── */
type Ctx = { licDhs: boolean; id: string; name: string; city: string; tz: string; plan: string; mods: string[]; off: Record<string, unknown>; cuenta: string | null; hoy: string; cat: string; subs: string[]; tipo: string | null;
  ov: string | null; ovFe: string | null; reply: number; feReply: number; contrato: number; salir: number; inscripcion: number; address: string | null; alConfirmar: boolean; phone: string | null; foto: string | null; delicado: boolean };
async function contexto(c: Q, negocio: string): Promise<(Ctx & { rubro: RubroInsc; neutro: boolean; consejo: boolean; kn: KindNinos | null; llama: boolean }) | null> {
  const x = (await c.query<Ctx>(
    `select b.id, b.name, b.city_id as city, ci.timezone as tz, coalesce(st.plan, 'free') as plan, b.modules_on as mods, coalesce(b.modules_off, '{}'::jsonb) as off, b.category_id as cat,
            case when b.works_from_home then null else b.address end as address, (b.works_from_home and b.address is not null) as "alConfirmar", b.phone, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            (select k.cuenta from negocio_cuenta_cobro(b.id) k where k.cobra) as cuenta,
            (now() at time zone ci.timezone)::date::text as hoy,
            exists (select 1 from licenses l where l.business_id = b.id and l.kind = 'pa_dhs_childcare' and l.member_id is null and l.status = 'valid' and licencia_vale(l.id)) as "licDhs",
            ${TIPO_SQL()} as tipo, coalesce((select array_agg(sc.name->>'es') from subcategorias_vivas sc where sc.id = any(b.subcategory_ids)), '{}') as subs, s.kind_override as ov, (select f.kind_override from fe_settings f where f.business_id = b.id) as "ovFe",
            coalesce(s.reply_h, ${cfgSql("insc_responder_h")}) as reply, ${cfgSql("fe_responder_h")} as "feReply", coalesce(s.contract_m, 0) as contrato, coalesce(s.cancel_fee_cents, 0) as salir, coalesce(s.signup_cents, 0) as inscripcion, negocio_delicado(b.id) as delicado
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id left join insc_settings s on s.business_id = b.id
      where b.id = $1 and b.status = 'active'`, [negocio])).rows[0];
  const rubro = x ? rubroInsc(x.cat) : null;
  if (!x || !rubro) return null;
  const kn = rubro === "ninos" ? kindNinosDe(x.tipo, x.ov) : null;
  // Seguridad · S-36 · TODA solicitud de Iglesias es NEUTRA (avisos sin el lugar ni el servicio; nota cifrada). consejo: el lugar de consejería u oración, donde todo se pide.
  const kf = rubro === "fe" ? kindFeDe(x.tipo, x.ovFe) : null;
  // Quién recibe por la app (fase4-edu-ninos-deporte §6 #9 y #10): guardería y cuidado en casa, solo con su licencia vigente; niñera y nana, nunca. Se llama.
  const llama = kn === "ninera" || (!!kn && esCuidado(kn) && !x.licDhs);
  return { ...sinCobro("inscripciones", { ...x, cuenta: pasarela.cuentaUsable(x.cuenta) }), rubro, kn, llama, neutro: kn === "terapia" || kn === "familia" || rubro === "fe" || x.delicado, consejo: kf === "consejo" || kf === "oracion", reply: rubro === "fe" ? x.feReply : x.reply };
}
type Svc = { id: string; k: KindInsc; name: Bi; cents: number; gratis: boolean; mat: number; plan: number; g1: boolean; lvl: boolean; team: boolean; sem: number | null; horas: number | null;
  cert: Bi | null; certBy: Bi | null; oficial: boolean; no: Bi[]; inc: Bi[]; foto: string | null; fe: string | null; dur: boolean };
const SVC_SQL = `select i.id::text, i.svc_kind as k, i.name, i.price_cents as cents, i.is_free as gratis, case when i.is_free then 0 else coalesce(i.deposit_cents, 0) end as mat, coalesce((i.svc_attrs->>'plan_n')::int, 0) as plan,
            coalesce((i.svc_attrs->>'g1')::boolean, false) as g1, coalesce((i.svc_attrs->>'lvl')::boolean, false) as lvl, coalesce((i.svc_attrs->>'team')::boolean, false) as team,
            (i.svc_attrs->>'sem')::int as sem, (i.svc_attrs->>'horas')::int as horas, i.svc_attrs->'cert' as cert, i.svc_attrs->'certBy' as "certBy",
            coalesce((i.svc_attrs->>'oficial')::boolean, false) as oficial, coalesce(i.svc_attrs->'no', '[]'::jsonb) as no, coalesce(i.svc_attrs->'inc', '[]'::jsonb) as inc, i.photos[1] as foto,
            i.svc_attrs->>'fe' as fe, (i.svc_attrs ? 'dur') as dur
       from items i where i.business_id = $1 and i.id = $2::bigint and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
        and i.svc_kind = any($3::text[]) and (${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$4")}) and ${CON_PRECIO_CATALOGO("i")}`;
/* C-0a · `op`: la solicitud ya hecha a la que el negocio le propone un cambio; su artículo se lee aunque hoy su control no lo deje salir (DE_LA_OPERACION). */
async function servicio(c: Q, negocio: string, id: string, op: string | null = null): Promise<Svc | null> {
  return (await c.query<Svc>(SVC_SQL, [negocio, id, KINDS_INSC, op])).rows[0] ?? null;
}
/* Los grupos del servicio que todavía se pueden pedir, con sus cupos libres (menos las ofertas vivas de la lista de espera). */
export type GrupoB = { id: string; label: Bi; inicio: string; fin: string | null; dows: number[]; min: number | null; libres: number; empezo: boolean; mia: boolean };
async function grupos(c: Q, x: Ctx, s: Svc, userId: string | null): Promise<GrupoB[]> {
  if (!x) return []; // Decisión DE · la ficha de lo ya aceptado se abre aunque el negocio no esté publicado: no hay nada que ofrecer
  const sigue = s.k === "mes" || s.k === "semana"; // una clase que sigue cada mes o semana admite gente después de empezar
  return (await c.query<GrupoB>(
    `select g.id::text, g.label, g.starts_on::text as inicio, g.ends_on::text as fin, g.dows, g.start_min as min, g.starts_on <= $2::date as empezo,
            greatest(0, g.seats_total - g.seats_outside - g.seats_booked - (select count(*)::int from waitlist_entries w where w.group_id = g.id and w.status = 'offered' and w.offered_until > now() and w.user_id is distinct from $4::uuid)) as libres,
            exists (select 1 from waitlist_entries w where w.group_id = g.id and w.status = 'offered' and w.offered_until > now() and w.user_id = $4::uuid) as mia
       from class_groups g where g.item_id = $1::bigint and g.status in ('open', 'started') and (g.ongoing or coalesce(g.ends_on, g.starts_on) >= $2::date) and ($3 or g.starts_on > $2::date)
      order by g.starts_on, g.start_min nulls first, g.id`, [s.id, x.hoy, sigue, userId])).rows;
}
export type BandaB = { id: string; label: Bi; min: number; max: number; libres: number; mia: boolean };
async function bandas(c: Q, negocio: string, userId: string | null): Promise<BandaB[]> {
  return (await c.query<BandaB>(
    `select o.id::text, o.label, o.band_min as min, o.band_max as max,
            greatest(0, o.openings - (select count(*)::int from waitlist_entries w where w.band_id = o.id and w.status = 'offered' and w.offered_until > now() and w.user_id is distinct from $2::uuid)) as libres,
            exists (select 1 from waitlist_entries w where w.band_id = o.id and w.status = 'offered' and w.offered_until > now() and w.user_id = $2::uuid) as mia
       from care_openings o where o.business_id = $1 and o.removed_at is null order by o.sort, o.band_min, o.id`, [negocio, userId])).rows;
}
/* El plan de pagos por escrito: el resto del curso en N pagos sin intereses, el primero el día que empieza y luego cada 30 días. */
export function calendarioPlan(resto: number, n: number, inicio: string): { n: number; cents: number; due: string }[] {
  if (!(n > 0) || resto <= 0) return [];
  const base = Math.floor(resto / n / 100) * 100, primero = resto - base * (n - 1);
  return Array.from({ length: n }, (_, i) => ({ n: i + 1, cents: i === 0 ? primero : base, due: sumarDiasI(inicio, 30 * i) }));
}
export function textoPlan(cal: { n: number; cents: number; due: string }[], negocio: string): Bi {
  const L = (es: boolean) => cal.map((p) => `${p.n}. ${usdI(p.cents)} · ${fechaCorta(p.due, es)}`).join("; ");
  return {
    es: `Plan de pagos sin intereses con ${negocio}: ${cal.length} pagos que se pagan en la escuela (${L(true)}). To’Latino no cobra estas cuotas ni las carga a tu tarjeta. Si cancelas antes de empezar, no debes nada del plan.`,
    en: `Interest-free payment plan with ${negocio}: ${cal.length} payments made at the school (${L(false)}). To’Latino does not charge these installments or put them on your card. If you cancel before starting, you owe nothing on the plan.`,
  };
}

/* 4ie · «Pedir fecha» de Iglesias: de mañana en 2 días a 60 días adelante (la oficina confirma, propone otra o dice que no hay). */
export function fechasFe(hoy: string): string[] { return Array.from({ length: 59 }, (_, i) => sumarDiasI(hoy, i + 2)); }
/* El tope de Free de Iglesias (§6 #6): 10 solicitudes al mes en la app. */
async function topeFe(c: Q, negocio: string): Promise<boolean> {
  const r = (await c.query<{ cap: number; usados: number }>(
    `select cfg_int('free_ops_cap') as cap,
            (select count(*)::int from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = b.city_id
              where o.business_id = $1 and o.kind <> 'table' and o.free_quota_month = to_char(now() at time zone ci.timezone, 'YYYY-MM')) as usados`, [negocio])).rows[0];
  return !!r && r.usados >= r.cap;
}

/* 4ie · En Iglesias se pide en la app solo lo que pide fecha (donativo o «con cita»), el catecismo (curso) y lo de consejería u oración;
   la misa, el culto y la ayuda gratis no se reservan (§6 #4: llegas a la hora). */
const pideFe = (s: Svc, consejo: boolean) => s.k === "curso" || s.fe === "don" || s.dur || consejo || NEUTRO_FE.test(`${s.name.es} ${s.name.en}`);

/* ── Lo que necesita la pantalla de inscribirse ── */
export type BookingInsc = {
  negocio: { id: string; nombre: string; foto: string | null; telefono: string | null }; rubro: RubroInsc; cuidado: boolean; neutro: boolean;
  svc: Svc; grupos: GrupoB[]; bandas: BandaB[]; necesitaGrupo: boolean; sinGrupos: boolean; mat: number; matLocal: number; plan: number; contrato: number; salir: number; inscripcion: number; escuela: boolean;
  g1: "si" | "usada" | null; para: Para[]; espera: { id: string; pos: number; estado: string; vence: string | null } | null; mias: number; free: boolean; llama: boolean; tarjeta: boolean; hoy: string;
  // 4ie · Iglesias: «Pedir fecha» (sin grupos con fecha: la fecha deseada y la franja), neutro (consejería) y el tope de Free (10 al mes).
  fecha: boolean; fechas: string[]; tope: boolean;
  noRecibe: Bi | null; // Seguridad · S-36 · Niños: por qué no recibe solicitudes por la app
  // 9n-5 · Los plazos de Sistema › Configuración que la pantalla dice (la oferta de la lista, la baja de una membresía, el borrado de los datos del niño).
  plazos: PlazosInsc;
  cerrado: Cierre | null; // no se pide por la app (puerta-insc): la página vuelve a la ficha, que dice por qué
};
export type PlazosInsc = { oferta: number; baja: number; purga: number };
export async function plazosInsc(): Promise<PlazosInsc> {
  const v = await valores("insc_oferta_h", "insc_baja_h", "ninos_purga_dias");
  return { oferta: v.insc_oferta_h, baja: v.insc_baja_h, purga: v.ninos_purga_dias };
}
export async function bookingInsc(negocio: string, svcId: string, userId: string | null): Promise<BookingInsc | null> {
  if (!ID.test(svcId)) return null;
  const x = await contexto(db(), negocio);
  const s = x ? await servicio(db(), negocio, svcId) : null;
  if (!x || !s) return null;
  if (x.rubro === "fe" && !pideFe(s, x.consejo)) return null;
  const G = await grupos(db(), x, s, userId);
  const cuidado = x.kn ? esCuidado(x.kn) : false;
  const B = cuidado && (s.k === "semana" || s.k === "mes") ? await bandas(db(), negocio, userId) : [];
  const tieneGrupos = (await db().query(`select 1 from class_groups where item_id = $1::bigint and status in ('open', 'started') limit 1`, [s.id])).rowCount! > 0;
  const g1 = s.g1 && s.k !== "curso" ? (userId && (await db().query(`select 1 from operations o join operation_events e on e.operation_id = o.id and e.kind = 'insc_g1' where o.user_id = $1::uuid and o.business_id = $2 and e.at > now() - interval '90 days' limit 1`, [userId, negocio])).rowCount ? "usada" : "si") : null;
  const espera = userId ? (await db().query<{ id: string; pos: number; estado: string; vence: string | null }>(
    `select w.id::text, w.status as estado, w.offered_until::text as vence,
            (select count(*)::int from waitlist_entries z where z.item_id = w.item_id and z.group_id is not distinct from w.group_id and z.band_id is not distinct from w.band_id and z.status = 'waiting' and z.id < w.id) as pos
       from waitlist_entries w where w.user_id = $1::uuid and w.item_id = $2::bigint and w.status in ('waiting', 'offered') order by w.id desc limit 1`, [userId, s.id])).rows[0] ?? null : null;
  const mias = userId ? ((await db().query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1::uuid and kind = 'enrollment' and (details->>'item_id') = $2 and status = any($3::text[])`, [userId, s.id, VIVAS])).rows[0]?.n ?? 0) : 0;
  const tarjeta = !!x.cuenta && x.plan === "pro" && x.rubro !== "fe";
  if (!tarjeta) s.mat = 0; // IV (POR-6) · sin cuenta activa la matrícula puesta espera: ni se ve ni se cobra (el precio es el mismo)
  const mat = s.k === "curso" && s.mat > 0 && tarjeta ? s.mat : 0;
  const fecha = x.rubro === "fe" && s.k === "clase" && !tieneGrupos;
  const tope = x.rubro === "fe" && x.plan !== "pro" && await topeFe(db(), x.id);
  return {
    negocio: { id: x.id, nombre: x.name, foto: x.foto, telefono: x.phone }, rubro: x.rubro, cuidado, svc: s, grupos: G, bandas: B,
    sinGrupos: !tieneGrupos, mat, matLocal: s.k === "curso" && s.mat > 0 && !mat ? s.mat : 0,
    plan: s.k === "curso" ? s.plan : 0, contrato: x.rubro === "dep" && s.k === "mes" ? x.contrato : 0, salir: x.rubro === "dep" && s.k === "mes" ? x.salir : 0, inscripcion: x.rubro === "dep" && s.k === "mes" ? x.inscripcion : 0, escuela: pideEscuela(x.kn),
    g1, para: x.rubro === "ninos" ? ["hijo"] : ["yo", "hijo", "otro"], espera, mias, free: x.plan !== "pro", llama: x.llama, tarjeta, hoy: x.hoy,
    neutro: x.neutro, noRecibe: x.kn ? await noRecibeNinos(db(), x.id, x.kn) : null, necesitaGrupo: !fecha && !B.length && (tieneGrupos || s.k === "curso" || s.k === "clase" || s.k === "hora"),
    fecha, fechas: fecha ? fechasFe(x.hoy) : [], tope, plazos: await plazosInsc(), cerrado: await puertaInsc(x.id, s, db()),
  };
}

/* ── Inscribirme ── */
export type InscIn = { vistoGratis?: boolean; visto?: import("./monto-visto").Montos; cond?: CondDep; svc: string; grupo?: string | null; banda?: string | null; para: Para; tutor?: boolean; tutorV?: string; nino?: unknown; nivel?: string | null; equipo?: string | null; nota?: string;
  plan?: boolean; sms?: boolean; pm?: string | null; clave: string; fecha?: string | null; franja?: string | null };
type Res = { ok: true; numero: string; bajo?: true } | { ok: false; msg: Bi; precio?: true; tarjeta?: true; grupo?: true; espera?: true; verificar?: import("./pagos/pasarela").Verificar };
const inicioTs = (ymd: string, min: number | null, tz: string) => ({ sql: `(($1::date + make_interval(mins => $2::int)) at time zone $3)`, args: [ymd, min ?? 480, tz] });
export async function inscribirme(userId: string, negocio: string, f: InscIn, entorno: string, ip: string | null): Promise<Res> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.svc))) return no("Revisa tu solicitud y vuelve a intentarlo.", "Check your request and try again.");
  const para: Para = f.para === "hijo" || f.para === "otro" ? f.para : "yo";
  // 4ie · La nota se filtra: seguro social, ITIN, tarjetas y cuentas se tapan ANTES de guardar (notaSinNumeros; la base lo comprueba en Iglesias).
  const nota = taparNumeros(limpio(f.nota, 200)).texto;
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  // Los datos del niño se revisan ANTES de tocar el dinero (y otra vez al guardarlos, cifrados).
  if (para === "hijo") {
    if (f.tutor !== true) return no("Confirma que eres su mamá, papá o tutor legal.", "Confirm you are the parent or legal guardian.");
    if ((f.tutorV ?? "1") !== TUTOR.v) return no("El texto que confirma el tutor cambió. Recarga la página y léelo.", "The text the guardian confirms has changed. Reload the page and read it."); // la pantalla de antes no manda versión: mostraba la 1
    const n = limpiarNino(f.nino);
    if (!n.ok) return no(n.es, n.en);
  }
  const c = await db().connect();
  const gd = guardia(c);
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number }; }
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "inscripcion", negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    // El candado del negocio: el cupo (grupo, banda u oferta) se cuenta y se toma dentro de él.
    await c.query(`select pg_advisory_xact_lock(hashtext('insc:' || $1))`, [negocio]);
    const x = await contexto(c, negocio);
    const s = x ? await servicio(c, negocio, String(f.svc)) : null;
    if (!x || !s || (x.rubro === "fe" && !pideFe(s, x.consejo))) { await c.query("rollback"); return no("Eso no se pide en línea.", "That is not requested online."); }
    const cambio = precioCambio(f.vistoGratis, s);
    if (cambio) { await c.query("rollback"); return no(cambio.es, cambio.en, { precio: true }); }
    if (x.off.svc) { await c.query("rollback"); return no(`${x.name} no recibe inscripciones en línea por ahora: llama al lugar.`, `${x.name} is not taking online enrollments right now: call the place.`); }
    const cerrado = x.kn ? await noRecibeNinos(c, x.id, x.kn) : null; // Seguridad · S-36
    if (cerrado) { await c.query("rollback"); return no(cerrado.es, cerrado.en); }
    const cierre = await puertaInsc(negocio, s, c); if (cierre) { await c.query("rollback"); return no(cierre.msg.es, cierre.msg.en); }
    if (x.llama) { await c.query("rollback"); return no(`Aquí no te inscribes por la app: llama o escribe a ${x.name}.`, `You do not enroll in the app here: call or message ${x.name}.`); }
    // Iglesias con Free recibe solicitudes, hasta 10 al mes (§6 #6); Educación, Niños y Deporte siguen con Pro.
    if (x.plan !== "pro" && x.rubro !== "fe") { await c.query("rollback"); return no(`Aquí no te inscribes por la app: llama o escribe a ${x.name}.`, `You do not enroll in the app here: call or message ${x.name}.`); }
    if (x.plan !== "pro" && await topeFe(c, x.id)) { await c.query("rollback"); return no(`${x.name} ya recibió las solicitudes de este mes en la app: llama a la oficina.`, `${x.name} already got this month's in-app requests: call the office.`); }
    if (x.rubro === "ninos" && para !== "hijo") { await c.query("rollback"); return no("Los programas de niños se piden para tu hijo o hija.", "Kids programs are requested for your child."); }
    const nivel = s.lvl ? (NIVELES.includes(f.nivel as Nivel) ? (f.nivel as Nivel) : null) : null;
    if (s.lvl && !nivel) { await c.query("rollback"); return no("Elige el nivel.", "Pick the level."); }
    const equipo = s.team ? limpio(f.equipo, 40) : "";
    if (s.team && equipo.length < 2) { await c.query("rollback"); return no("Escribe el nombre del equipo.", "Write the team name."); }
    // Grupo o banda de edad.
    const cuidado = x.kn ? esCuidado(x.kn) : false;
    const G = await grupos(c, x, s, userId);
    const tieneGrupos = (await c.query(`select 1 from class_groups where item_id = $1::bigint and status in ('open', 'started') limit 1`, [s.id])).rowCount! > 0;
    let g: GrupoB | null = null, b: BandaB | null = null;
    // Guardería y cuidado en casa: el cupo es por edad (bandas); entonces no se pide grupo.
    const BB = cuidado && (s.k === "semana" || s.k === "mes") ? await bandas(c, negocio, userId) : [];
    // 4ie · «Pedir fecha» (Iglesias, sin grupos con fecha): la fecha deseada y la franja; la oficina confirma.
    const modoFecha = x.rubro === "fe" && s.k === "clase" && !tieneGrupos;
    const franja = modoFecha ? FRANJAS.find((z) => z[0] === f.franja) ?? null : null;
    if (modoFecha && (!fechasFe(x.hoy).includes(String(f.fecha ?? "")) || !franja)) { await c.query("rollback"); return no("Elige la fecha y la franja.", "Pick the date and the time of day.", { grupo: true }); }
    if (!modoFecha && !BB.length && (tieneGrupos || s.k === "curso" || s.k === "clase" || s.k === "hora")) {
      g = G.find((y) => y.id === String(f.grupo ?? "")) ?? null;
      if (!tieneGrupos) { await c.query("rollback"); return no("Todavía no hay grupos con fecha. Anótate en la lista de espera o llama al lugar.", "There are no dated groups yet. Join the waitlist or call the place.", { espera: true }); }
      if (!g) { await c.query("rollback"); return no("Elige el grupo.", "Pick the group.", { grupo: true }); }
      if (g.libres < 1 && !g.mia) { await c.query("rollback"); return no("Ese grupo se llenó. Elige otro o anótate en la lista de espera.", "That group filled up. Pick another or join the waitlist.", { grupo: true, espera: true }); }
    }
    if (BB.length) {
      {
        b = BB.find((y) => y.id === String(f.banda ?? "")) ?? null;
        if (!b) { await c.query("rollback"); return no("Elige la edad.", "Pick the age.", { grupo: true }); }
        if (b.libres < 1 && !b.mia) { await c.query("rollback"); return no("No quedan cupos para esa edad. Anótate en la lista de espera.", "No openings left for that age. Join the waitlist.", { grupo: true, espera: true }); }
      }
    }
    // La edad o el grado del niño tiene que caber en el cupo (la licencia del lugar es por edades) o en lo que el programa atiende.
    const ed = x.rubro === "ninos" && para === "hijo" ? limpiarNino(f.nino) : null, noCabe = ed?.ok ? await edadNoCabe(c, negocio, ed.v, b) : null;
    if (noCabe) { await c.query("rollback"); return no(noCabe.es, noCabe.en, { grupo: true }); }
    // Una inscripción viva por persona, servicio y grupo («para mí»); para hijos u otras personas, hasta 4 en el mismo grupo.
    const vivas = (await c.query<{ n: number; yo: number }>(
      `select count(*)::int as n, count(*) filter (where details->>'for' = 'yo')::int as yo from operations where user_id = $1 and kind = 'enrollment' and status = any($2::text[])
          and details->>'item_id' = $3 and coalesce(details->>'group_id', '') = $4 and coalesce(details->>'band_id', '') = $5`, [userId, VIVAS, s.id, g?.id ?? "", b?.id ?? ""])).rows[0]!;
    if ((para === "yo" && vivas.yo > 0) || vivas.n >= 4) { await c.query("rollback"); return no("Ya tienes esta inscripción. Mírala en Mi cuenta.", "You already have this enrollment. See it in My account."); }
    if (((await c.query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1 and kind = 'enrollment' and status in ('pending', 'change_proposed')`, [userId])).rows[0]?.n ?? 0) >= 5) {
      await c.query("rollback"); return no("Tienes 5 inscripciones esperando respuesta. Espera a que te contesten.", "You have 5 enrollments waiting for a reply. Wait for an answer.");
    }
    // Hasta cuándo responde el lugar: reply_h, y nunca después de 12 h antes de que empiece el grupo.
    const empieza = modoFecha ? String(f.fecha) : g && !g.empezo ? g.inicio : null;
    const resp = (await c.query<{ rb: string; ok: boolean; ini: string | null }>(
      `select least(now() + make_interval(hours => $4::int), case when $1::date is null then 'infinity'::timestamptz else ${inicioTs("", null, "").sql} - interval '12 hours' end)::text as rb,
              least(now() + make_interval(hours => $4::int), case when $1::date is null then 'infinity'::timestamptz else ${inicioTs("", null, "").sql} - interval '12 hours' end) > now() + interval '1 hour' as ok,
              case when $1::date is null then null else ${inicioTs("", null, "").sql}::text end as ini`,
      [empieza, franja ? franja[3] : g?.min ?? 480, x.tz, x.reply])).rows[0]!;
    if (!resp.ok) { await c.query("rollback"); return no("Ese grupo empieza muy pronto para que te confirmen: elige otro o llama al lugar.", "That group starts too soon to confirm you: pick another or call the place.", { grupo: true }); }
    // Primera clase gratis: una vez por persona y lugar cada 90 días.
    const g1 = s.g1 && s.k !== "curso" && !(await c.query(`select 1 from operations o join operation_events e on e.operation_id = o.id and e.kind = 'insc_g1' where o.user_id = $1 and o.business_id = $2 and e.at > now() - interval '90 days' limit 1`, [userId, negocio])).rowCount;
    // El dinero: solo la matrícula de un curso, y solo si el lugar cobra con tarjeta.
    // Iglesias nunca cobra en la app (sinDineroEnVisitas): ni matrícula ni donativo.
    if (!x.cuenta) s.mat = 0; // IV (POR-6) · la matrícula en espera tampoco queda en la inscripción
    const mat = x.rubro === "fe" ? 0 : s.k === "curso" && s.mat > 0 && x.cuenta ? s.mat : 0;
    const planN = f.plan === true && s.k === "curso" && s.plan > 0 && (g?.inicio ?? null) ? s.plan : 0;
    // Seguridad · S-48 · Lo que la pantalla enseñó (el precio, la matrícula de hoy y cada pago del plan) contra lo vigente, antes de retener o guardar.
    const cal = planN && g ? calendarioPlan(s.cents - s.mat, planN, g.inicio) : [];
    const mv = montoVisto(f.visto, { total: x.rubro === "fe" ? 0 : s.cents, deposito: mat, ...(cal.length ? { cuota: Math.max(...cal.map((p) => p.cents)) } : {}) });
    if (!mv.vale) { await c.query("rollback"); return no(mv.msg.es, mv.msg.en, { precio: true }); }
    // ND-2 · Lo mismo con las condiciones de una membresía: el contrato, lo que cuesta salirse y la cuota de inscripción.
    const cond = x.rubro === "dep" && s.k === "mes" ? condicionesVistas(f.cond, x) : null;
    if (cond) { await c.query("rollback"); return no(cond.es, cond.en, { precio: true }); }
    const numero = `I-${(await c.query<{ n: string }>(`select nextval('insc_seq')::text as n`)).rows[0]!.n}`;
    let ret: Awaited<ReturnType<typeof pasarela.retener>> | null = null, fee = 0;
    if (mat > 0) {
      const pm = typeof f.pm === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(f.pm) ? f.pm : null;
      if (!pm) { await c.query("rollback"); return no(...AHORA_PIDE, { tarjeta: true, precio: true }); }
      fee = Math.min(await comision(c, "insc", mat), mat);
      const tv = await tarjetaParaCobrar(userId, pm);
      if (!tv.ok) { await c.query("rollback"); return no(tv.mensaje.es, tv.mensaje.en); }
      const cliente = await pasarela.cliente(userId, pm).catch(() => null);
      const idem = `insc-${f.clave}-${pm.slice(-24)}`;
      await ponerAcceso(c, { usuario: userId }); // el libro de cobros tiene RLS
      if (!(await soltarOtroMonto(c, { base: idem, monto: mat, userId, negocio: x.id, ciudad: x.city, numero }))) { await c.query("rollback"); return no("Tu banco no respondió. Prueba de nuevo en un momento.", "Your bank did not respond. Try again in a moment."); }
      ret = await pasarela.retener({ centavos: mat, comision: fee, destino: x.cuenta!, pm, cliente, idem: `insc-${f.clave}-${pm.slice(-24)}`, usuario: { id: userId, negocio: x.id, ciudad: x.city }, meta: { enrollment: numero, business_id: x.id } });
      if (!ret.ok) { await c.query("rollback"); const d = alNoRetener(ret, { es: "No se cobró nada.", en: "Nothing was charged." }); return no(d.es, d.en, { tarjeta: true }); }
      const suya: Retenida = { pi: ret.pi, que: { es: `Inscripción (se retuvo la matrícula y no se guardó)`, en: `Enrollment (fee held and not saved)` }, monto: mat, persona: userId, negocio: x.id, ciudad: x.city, llave: idem };
      if (ret.estado === "accion") { await c.query("rollback"); return bancoPide(ret, suya); }
      await gd.tomar(suya);
    } else {
      // El banco ya había verificado una matrícula y ahora no se cobra ninguna: esa retención se suelta (si no se pudo, la suelta el barrido).
      await ponerAcceso(c, { usuario: userId });
      await soltarOtroMonto(c, { base: `insc-${f.clave}-`, prefijo: true, monto: 0, userId, negocio: x.id, ciudad: x.city, numero });
    }
    // Lo que importa se COPIA al enviar.
    const neutro = x.neutro;
    const fLabel = modoFecha && franja ? { es: `${fechaCorta(String(f.fecha), true)} · ${franja[1]}`, en: `${fechaCorta(String(f.fecha), false)} · ${franja[2]}` } : null;
    const det = { ...(s.gratis ? { gratis: true } : {}), rubro: x.rubro, k: s.k, item_id: s.id, svc: s.name, group_id: g?.id ?? null, band_id: b?.id ?? null, group: fLabel ?? (g ? g.label : b ? b.label : null), starts_on: modoFecha ? String(f.fecha) : g?.inicio ?? null, ends_on: g?.fin ?? null,
      fecha: modoFecha || undefined, franja: franja ? franja[0] : undefined,
      start_min: franja ? franja[3] : g?.min ?? null, dows: g?.dows ?? [], for: para, guardian_ok: para === "hijo", ...(para === "hijo" ? { guardian_v: TUTOR.v, guardian_at: new Date().toISOString() } : {}), level: nivel, team_name: equipo || null, price_cents: s.cents, mat_cents: s.k === "curso" ? s.mat : 0,
      mat_app: mat, plan_n: planN, cert: s.cert, cert_by: s.certBy, oficial: s.oficial, no: s.no, contract_m: x.rubro === "dep" && s.k === "mes" ? x.contrato : 0,
      cancel_fee_cents: x.rubro === "dep" && s.k === "mes" ? x.salir : 0, ...(x.rubro === "dep" && s.k === "mes" ? { signup_cents: x.inscripcion } : {}), g1, sms: f.sms !== false, neutro, cuidado };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, customer_note, details, party_size, subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, client_key, is_test, free_quota_month)
       values ($1, 'enrollment', $2, $3, $4, 'pending', $5::timestamptz, nullif($6, ''), $7::jsonb, 1, $8, $8, $9, $10, $11::timestamptz, $12, $13,
               case when $14 then (select to_char(now() at time zone ci.timezone, 'YYYY-MM') from cities ci where ci.id = $2) end) returning id::text`,
      [numero, x.city, x.id, userId, resp.ini, para === "yo" && x.rubro !== "fe" ? nota : "", JSON.stringify(det), x.rubro === "fe" ? 0 : s.cents, mat, mat > 0 ? "app" : s.cents > 0 && x.rubro !== "fe" ? "local" : "none", resp.rb, f.clave, entorno !== "produccion", x.plan !== "pro"])).rows[0]!.id;
    // El cupo, dentro del candado (la base no deja pasarse).
    if (g) {
      const u = await c.query(`update class_groups set seats_booked = seats_booked + 1, updated_at = now() where id = $1::bigint and seats_total - seats_outside - seats_booked >= 1`, [g.id]);
      if (!u.rowCount) { await gd.deshacer(); return no("Ese grupo se llenó. Elige otro o anótate en la lista de espera.", "That group filled up. Pick another or join the waitlist.", { grupo: true, espera: true }); }
    }
    if (b) {
      const u = await c.query(`update care_openings set openings = openings - 1, updated_at = now() where id = $1::bigint and openings >= 1`, [b.id]);
      if (!u.rowCount) { await gd.deshacer(); return no("No quedan cupos para esa edad. Anótate en la lista de espera.", "No openings left for that age. Join the waitlist.", { grupo: true, espera: true }); }
    }
    // Si venía de una oferta de la lista de espera, la oferta queda usada.
    if (g?.mia || b?.mia) await c.query(`update waitlist_entries set status = 'accepted', operation_id = $2::bigint, updated_at = now() where user_id = $1 and status = 'offered' and ${g ? "group_id = $3::bigint" : "band_id = $3::bigint"}`, [userId, op, g?.id ?? b?.id]);
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, 1, $4, $4, 0, '[]'::jsonb)`, [op, s.id, JSON.stringify(s.name), s.cents]);
    // Iglesias, y «Para otra persona» en cualquiera: la nota va cifrada (op_private) y se borra a su plazo; nunca en operations.
    // E5 (BM) · op_private tiene RLS: la escribe la persona que inscribe (su operación), declarada.
    if (x.rubro === "fe" && neutro && nota && para !== "hijo") {
      await ponerAcceso(c, { usuario: userId });
      await guardarNotaFe(c, op, nota);
    }
    if (x.rubro !== "fe" && para === "otro" && nota) {
      await ponerAcceso(c, { usuario: userId });
      await guardarNotaFe(c, op, nota, "otro");
    }
    if (para === "hijo") {
      await ponerAcceso(c, { usuario: userId });
      const r = await guardarNino(c, op, pideEscuela(x.kn) ? f.nino : { ...(f.nino as object), escuela: null }); // ND-8
      if (!r.ok) { await gd.deshacer(); return no(r.es, r.en); }
    }
    if (planN && g) {
      await c.query(`insert into plan_terms (operation_id, version, text, schedule, total_cents, ip) values ($1::bigint, 1, $2::jsonb, $3::jsonb, $4, $5)`,
        [op, JSON.stringify(textoPlan(cal, x.name)), JSON.stringify(cal), cal.reduce((a, p) => a + p.cents, 0), ip ? ip.slice(0, 64) : null]);
    }
    if (ret?.ok) await registrarRetencion(c, { opId: op, userId, negocio: x.id, city: x.city, total: mat, comision: fee, r: ret, pm: f.pm ?? undefined, kind: "deposit" });
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'insc_sent', 'user', $2)`, [op, userId]);
    if (g1) await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'insc_g1', 'user', $2)`, [op, userId]);
    await cerrarLlave(c, userId, f.clave, "inscripcion", negocio, { numero }); // Seguridad · S-65
    await gd.guardar();
    return { ok: true, numero, ...(mv.bajo ? { bajo: true as const } : {}) };
  } catch (err) {
    await gd.fallo();
    const fuera = textoParteFuera(err, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw err;
  } finally {
    c.release();
  }
}

/* ── Datos y avisos ── */
type Op = { id: string; num: string; codigo: string | null; biz: string; negocio: string; uid: string; cliente: string | null; status: string; detail: string | null; tz: string; city: string; det: Record<string, unknown>;
  mat: number; pay: string | null; pid: string | null; amount: number | null; refunded: number | null; hoy: string; sent: string; cxReq: string | null };
const SEL_INSC = `select o.id::text, o.number as num, o.business_id as biz, b.name as negocio, o.user_id::text as uid, nullif(u.first_name, '') as cliente, o.status, o.status_detail as detail,
                    c.timezone as tz, o.city_id as city, o.details as det, o.deposit_cents as mat, o.pay_status as pay, p.id::text as pid, p.failure_code as codigo, p.amount_cents as amount, p.refunded_cents as refunded,
                    (now() at time zone c.timezone)::date::text as hoy, o.sent_at::text as sent, o.details->>'cancel_req_at' as "cxReq"
               from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id
               left join payments p on p.operation_id = o.id and p.kind = 'deposit'`;
async function leerInsc(c: Q, where: string, args: unknown[], lock = false): Promise<Op | null> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — leerInsc() es privada y cada llamada de este archivo pasa una condición fija con $1/$2
  return (await c.query<Op>(`${SEL_INSC} where o.kind = 'enrollment' and ${where}${lock ? " for update of o" : ""}`, args)).rows[0] ?? null;
}
/* Seguridad · S-02 · Leer fuera de una transacción, con quién pide declarado (el cobro tiene RLS: sin declarar se leería «sin cobro»). */
async function leerInscComo(a: Acceso, where: string, args: unknown[]): Promise<Op | null> {
  return txAcceso(a, (c) => leerInsc(c, where, args));
}
export const lockN = (c: PoolClient, negocio: string) => c.query(`select pg_advisory_xact_lock(hashtext('insc:' || $1))`, [negocio]);
/* Seguridad · S-46 · Lo que el equipo tiene oculto (el servicio, el lugar o, en Iglesias, «Pedir fecha e inscripciones» por posible estafa) no se confirma ni se acepta. Se toma ANTES que la inscripción y en el orden de todos: negocio, artículo,
   reserva; si lo están ocultando ahora mismo, se espera y se mira ya cambiado. */
async function ocultoPorElEquipo(c: PoolClient, negocio: string, numero: string): Promise<"negocio" | "servicio" | null> {
  const b = (await c.query<{ st: string; pausa: string | null }>(`select status as st, modules_off->'svc'->>'reason' as pausa from businesses where id = $1 for share`, [negocio])).rows[0];
  const i = (await c.query<{ st: string }>(`select i.status as st from items i where i.business_id = $1 and i.id = (select entero_o_nulo(o.details->>'item_id') from operations o where o.business_id = $1 and o.number = $2) for share of i`, [negocio, numero])).rows[0];
  return !b || ["hidden", "suspended", "closed"].includes(b.st) ? "negocio" : i?.st === "hidden" || pausaPorEstafa(b.pausa) ? "servicio" : null;
}
/* Cuándo empieza, para los avisos y la pantalla: « · Lun y Mié 7 PM · empieza el 5 oct». */
export function cuandoInsc(det: Record<string, unknown>, es: boolean) {
  const ini = det.starts_on ? String(det.starts_on) : null, dows = (det.dows as number[]) ?? [], min = det.start_min == null ? null : Number(det.start_min);
  const lbl = dows.length || min != null ? etiquetaGrupo(dows, min, es) : "";
  return `${lbl ? ` · ${lbl}` : ""}${ini ? (es ? ` · empieza el ${fechaCorta(ini, true)}` : ` · starts ${fechaCorta(ini, false)}`) : ""}`;
}
/* 4ie · Iglesias: las mismas plantillas, NEUTRAS (insc_fen_*: sin el lugar, el servicio ni el motivo; guardián avisoFeNeutro). Seguridad · S-36 · En toda solicitud de
   Iglesias, también en las que se pidieron antes; insc_fe_* queda para leer los avisos que ya salieron. */
const FE_TPL = ["insc_ok", "insc_alt", "insc_no", "insc_exp", "insc_cx", "insc_biz_cx", "insc_grupo_cx", "insc_empieza", "insc_done", "insc_alt_fin", "insc_cancelada", "insc_oferta", "insc_seg_cx", "insc_espera", "insc_sigue", "insc_paso"];
export const tplFe = (tpl: string, neutro: boolean) => (FE_TPL.includes(tpl) ? `${neutro ? "insc_fen_" : "insc_fe_"}${tpl.slice(5)}` : tpl);
async function avisarCliente(numero: string, tpl0: string, extra: Record<string, string | Bi> = {}, unaVez?: string) {
  const o = await leerInscComo({ sistema: "avisos-insc" }, "o.number = $1", [numero]);
  if (!o) return;
  const tpl = o.det.rubro === "fe" ? tplFe(tpl0, true) : tpl0;
  const { avisar } = await import("./avisos");
  // 25 nov (LAUNCH e) · Cada valor en los dos idiomas: avisos › avisar pone el de quien lo recibe (antes «empieza el 5 oct» también en un aviso en inglés).
  return avisar(o.uid, tpl, { negocio: o.negocio, cuando: { es: cuandoInsc(o.det, true), en: cuandoInsc(o.det, false) }, mat: "", dev: "", grupo: "", cert: "", ...extra }, { href: `/insc/${numero}`, ref: ["enrollment", numero], sinSms: o.det.sms === false, ...(unaVez ? { unaVez } : {}) });
}
/* 25 nov (LAUNCH «el dinero dice lo que pasó» e) · Cada valor del aviso al negocio en los dos idiomas: avisos › avisar pone el del dueño que lo recibe
   (antes el servicio, las personas y el día salían en español también en un aviso en inglés). Guardián avisoNegUnIdioma. */
const svcAvisoBi = (o: Op): Bi => { const s = o.det.svc as Bi | undefined; return reservada(o) || !s?.es ? { es: "una inscripción", en: "an enrollment" } : { es: s.es, en: s.en || s.es }; };
/* Seguridad · S-36 · El aviso al negocio de una solicitud delicada (la de Iglesias, siempre) sale en su forma neutra: biz_inscn_*, con el número y sin la persona, el servicio ni el grupo. */
/* Lo que del dinero lee quien no lleva Cobros: sin montos. */
const conSin = (x: Bi, sin: Bi): Bi & { sin: Bi } => ({ es: x.es, en: x.en, sin });
const reservada = (o: Op) => !!o.det.neutro || o.det.rubro === "fe";
export const tplNeg = (tpl: string, neutro: boolean) => (neutro ? tpl.replace(/^biz_insc/, "biz_inscn") : tpl);
async function avisarNeg(numero: string, tpl: string, extra: VarsNegocio = {}) {
  const o = await leerInscComo({ sistema: "avisos-insc" }, "o.number = $1", [numero]);
  if (!o) return;
  const { avisarNegocio } = await import("./avisos");
  const r = reservada(o);
  await avisarNegocio(o.biz, tplNeg(tpl, r), { ...(r ? { num: numero } : { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, servicio: svcAvisoBi(o) }), grupo: "", mat: "", vence: "", ...(r && tpl.endsWith("_din") ? { num: await solicitudDe(o.id) } : {}) /* sin Cobros, el día en vez del número */, ...extra }, { href: `/panel/${o.biz}/hoy?det=insc:${numero}`, ref: ["enrollment", numero] });
}
export async function avisarInscNueva(numero: string) {
  const o = await leerInscComo({ sistema: "avisos-insc" }, "o.number = $1", [numero]);
  if (!o) return;
  const rb = (await db().query<{ h: string; d: string; m: string }>(`select to_char(respond_by at time zone $2, 'FMHH12:MI AM') as h, to_char(respond_by at time zone $2, 'FMDD/FMMM') as d, to_char(respond_by at time zone $2, 'FMMM/FMDD') as m from operations where id = $1::bigint`, [o.id, o.tz])).rows[0];
  const gr = o.det.group as Bi | undefined;
  await avisarNeg(numero, "biz_insc", { grupo: gr?.es ? { es: ` · ${gr.es}`, en: ` · ${gr.en || gr.es}` } : "", mat: o.mat ? conSin({ es: ` Matrícula ${usdI(o.mat)} retenida.`, en: ` ${usdI(o.mat)} fee held.` }, { es: "", en: "" }) : "",
    vence: rb ? { es: `${rb.h} del ${rb.d}`, en: `${rb.h} on ${rb.m}` } : "" });
}
async function ev(c: PoolClient, op: string, kind: string, actor: "user" | "member" | "system", actorId: string | null, note?: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);
}
/* Devolver el cupo (grupo o banda) de una inscripción que deja de estar viva. Solo aquí y dentro del candado. */
export async function soltarCupo(c: PoolClient, det: Record<string, unknown>) {
  if (det.group_id) await c.query(`update class_groups set seats_booked = greatest(0, seats_booked - 1), updated_at = now() where id = $1::bigint`, [String(det.group_id)]);
  if (det.band_id) await c.query(`update care_openings set openings = least(20, openings + 1), updated_at = now() where id = $1::bigint`, [String(det.band_id)]);
}
/* 9v · El lugar cancela (una inscripción o el grupo que no abre): lo que de verdad pasó con la matrícula (devolverAlCancelar: hecha · en camino · fallida,
   que alerta al equipo · liberada · nada), en el aviso ({dinero}) y en lo que ve el lugar; nunca «Te devolvemos todo» sin mirar. */
async function devolverYAvisar(o: Op, tpl: "insc_biz_cx" | "insc_grupo_cx", mot: string, actorId: string, motivo: string, idem: string): Promise<DevCancelar> {
  const d = await devolverAlCancelar(o, { actorId, motivo, idem });
  await avisarCliente(o.num, tpl, { motivo: mot, dinero: dineroAlCancelar(d) });
  return d;
}
/* Si ya empezó lo dice la FECHA de esa inscripción; la marca «Empezó» solo cuenta cuando no tiene fecha. */
const empezo = (o: Op) => yaEmpezo(o.det.starts_on ? String(o.det.starts_on) : null, o.hoy, o.detail);
const TODAVIA = (inicio: string) => no(`Empieza el ${fechaCorta(inicio, true)}: se marca desde ese día.`, `It starts ${fechaCorta(inicio, false)}: you can mark it from that day.`);
type ResI = { ok: true } | { ok: false; msg: Bi };

/* ── El lugar responde: Confirmar · Otro grupo · No hay cupo ── */
export type PasoInsc = "confirmar" | "otro" | "nohay";
export async function responderInsc(negocio: string, numero: string, paso: PasoInsc, actorId: string, alt?: string): Promise<ResI & { soltada?: SoltadaVista }> {
  if (!NUM_I.test(numero)) return no("Esa inscripción no existe.", "That enrollment does not exist.");
  await vencerInsc({ negocio, numero });
  let despues: (() => Promise<void>) | null = null, soltada: SoltadaVista | undefined;
  const r = await tx(async (c): Promise<ResI> => {
    await lockN(c, negocio);
    await ponerAcceso(c, { negocio });
    const oculto = paso !== "nohay" ? await ocultoPorElEquipo(c, negocio, numero) : null;
    const o = await leerInsc(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Esa inscripción no existe.", "That enrollment does not exist.");
    // 9v (quinta tanda) · «se liberó» solo si ya no está retenida; si la pasarela no la soltó todavía, se dice así.
    if (o.status !== "pending") return o.status === "expired" ? (o.pay === "held" ? no("Pasó el tiempo para responder: la inscripción venció. La retención de la matrícula todavía no se soltó: se sigue soltando sola.", "The time to reply passed: the enrollment expired. The fee hold has not come off yet: it keeps being released automatically.") : no("Pasó el tiempo para responder: la inscripción venció y se liberó la matrícula.", "The time to reply passed: the enrollment expired and the fee was released.")) : no("Esta inscripción ya cambió. Actualiza la pantalla.", "This enrollment already changed. Refresh the screen.");
    if (paso === "nohay") {
      await c.query(`update operations set status = 'declined', answered_at = now(), respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      await soltarCupo(c, o.det);
      await ev(c, o.id, "insc_no", "member", actorId);
      // 9v (quinta tanda) · Lo que de verdad pasó con la retención (soltarRetencion: la que no se soltó alerta hold_stuck al equipo); nunca «Se liberó» sin mirar.
      despues = async () => {
        const s = await soltarRetencion(o.id, { es: "No hay cupo (el lugar)", en: "No opening (the place)" }); soltada = vistaSoltada(s);
        await avisarCliente(numero, "insc_no", { dev: o.mat ? soltadaO(s, { es: ` Se liberó tu matrícula de ${usdI(o.mat)}.`, en: ` Your ${usdI(o.mat)} fee was released.` }) : { es: " No se cobró nada.", en: " Nothing was charged." } });
      };
      return { ok: true };
    }
    if (oculto) return oculto === "negocio" ? { ok: false, msg: textoParte("negocio", "negocio") } : no("To'Latino está revisando este servicio: por ahora no se puede confirmar ni proponer otro grupo. No se cobró nada. Si no vuelve a tiempo, la solicitud vence sola.", "To'Latino is reviewing this service: for now it cannot be confirmed and you cannot propose another group. Nothing was charged. If it is not back in time, the request expires on its own."); // S-46
    const cerrado = await negocioNoRecibeNinos(c, negocio); // Seguridad · S-36 · confirmar o proponer otro grupo es recibir a alguien nuevo
    if (cerrado) return no(cerrado.neg.es, cerrado.neg.en);
    if (paso === "otro" && o.det.fecha) {
      // 4ie · Iglesias «Pedir fecha»: la oficina propone otra fecha y franja («AAAA-MM-DD|franja»).
      const [fe, fr] = String(alt ?? "").split("|"), franja = FRANJAS.find((z) => z[0] === fr);
      if (!fe || !franja || !fechasFe(o.hoy).includes(fe)) return no("Elige la otra fecha y la franja.", "Pick the other date and time of day.");
      if (fe === o.det.starts_on && fr === o.det.franja) return no("Esa es la misma fecha que pidieron.", "That is the same date they asked for.");
      const label = { es: `${fechaCorta(fe, true)} · ${franja[1]}`, en: `${fechaCorta(fe, false)} · ${franja[2]}` };
      const rb = (await c.query<{ rb: string }>(`select least(now() + interval '48 hours', (($1::date + make_interval(mins => $2::int)) at time zone $3) - interval '12 hours')::text as rb`, [fe, franja[3], o.tz])).rows[0]!.rb;
      await c.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'date', $2::jsonb, $3, 'business', $4::timestamptz)`,
        [o.id, JSON.stringify({ group_id: null, label, starts_on: fe, ends_on: null, start_min: franja[3], dows: [], franja: franja[0], from: o.det.starts_on }), actorId, rb]);
      await c.query(`update operations set status = 'change_proposed', answered_at = now(), respond_by = $2::timestamptz, updated_at = now() where id = $1::bigint`, [o.id, rb]);
      await ev(c, o.id, "insc_alt", "member", actorId, { es: `Propusiste ${label.es}`, en: `You proposed ${label.en}` });
      despues = async () => { await avisarCliente(numero, "insc_alt", { grupo: label }); };
      return { ok: true };
    }
    if (paso === "otro" && !(await contexto(c, negocio))) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE
    if (paso === "otro") {
      if (!ID.test(String(alt))) return no("Elige el otro grupo.", "Pick the other group.");
      if (String(alt) === String(o.det.group_id ?? "")) return no("Ese es el mismo grupo que pidieron.", "That is the same group they asked for.");
      const x = (await contexto(c, negocio))!, s = await servicio(c, negocio, String(o.det.item_id), o.id);
      const g = s ? (await grupos(c, x, s, null)).find((y) => y.id === String(alt)) : null;
      if (!g || g.libres < 1) return no("Ese grupo no tiene cupo.", "That group has no openings.");
      if (o.det.for === "yo" && (await c.query(`select 1 from operations where user_id = $1::uuid and kind = 'enrollment' and status = any($2::text[]) and details->>'for' = 'yo' and details->>'group_id' = $3 and id <> $4::bigint`, [o.uid, VIVAS, g.id, o.id])).rowCount)
        return no("Esa persona ya está inscrita en ese grupo.", "That person is already enrolled in that group.");
      // El cupo se mueve: se suelta el pedido y se aparta el propuesto mientras la persona decide.
      await soltarCupo(c, o.det);
      const u = await c.query(`update class_groups set seats_booked = seats_booked + 1, updated_at = now() where id = $1::bigint and seats_total - seats_outside - seats_booked >= 1`, [g.id]);
      if (!u.rowCount) throw new Error("cupo");
      const rb = (await c.query<{ rb: string }>(`select least(now() + interval '48 hours', (($1::date + make_interval(mins => $2::int)) at time zone $3) - interval '12 hours')::text as rb`, [g.inicio, g.min ?? 480, o.tz])).rows[0]!.rb;
      await c.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'date', $2::jsonb, $3, 'business', $4::timestamptz)`,
        [o.id, JSON.stringify({ group_id: g.id, label: g.label, starts_on: g.inicio, ends_on: g.fin, start_min: g.min, dows: g.dows, from: o.det.group_id }), actorId, rb]);
      await c.query(`update operations set status = 'change_proposed', answered_at = now(), respond_by = $2::timestamptz, details = details || $3::jsonb, updated_at = now() where id = $1::bigint`,
        [o.id, rb, JSON.stringify({ group_id: null, alt_group_id: g.id })]);
      await ev(c, o.id, "insc_alt", "member", actorId, { es: `Propusiste ${g.label.es}`, en: `You proposed ${g.label.en}` });
      despues = async () => { await avisarCliente(numero, "insc_alt", { grupo: o.det.rubro === "fe" ? { es: `empieza el ${fechaCorta(g.inicio, true)}`, en: `starts ${fechaCorta(g.inicio, false)}` } : { es: `${g.label.es} · empieza el ${fechaCorta(g.inicio, true)}`, en: `${g.label.en || g.label.es} · starts ${fechaCorta(g.inicio, false)}` }, mat: o.mat ? { es: ` Tu matrícula sigue retenida.`, en: ` Your fee is still on hold.` } : "" }); };
      return { ok: true };
    }
    if (o.mat > 0 && o.pay !== "held") return no("La matrícula de esta inscripción ya no está retenida. Usa «No hay cupo»: la persona puede pedirla otra vez.", "This enrollment's fee is no longer held. Use “No openings”: the person can request again.");
    await c.query(`update operations set status = 'confirmed', answered_at = now(), confirmed_at = now(), respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
    await ev(c, o.id, "insc_ok", "member", actorId);
    await porDecir(c, o.id);
    despues = async () => { await cobrarYDecir(o.id, () => cobrarOperacion(o.id), (d) => avisarCliente(numero, "insc_ok", { mat: d.e === "cobrado" ? { es: ` Se cobró la matrícula de ${d.monto}; se descuenta del total.`, en: ` The ${d.monto} fee was charged; it comes off the total.` } : d.cliente })); };
    return { ok: true };
  }).catch(sinParte("negocio")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok && soltada ? { ok: true, soltada } : r;
}

/* ── La persona: cancelar (o pedir la baja de una membresía), aceptar el otro grupo o «No me sirve» ── */
export type QueInsc = "cancelar" | "aceptar" | "nogracias";
export async function inscCliente(userId: string, numero: string, que: QueInsc, visto?: unknown): Promise<ResI & { cambio?: true; quedo?: boolean; baja?: boolean; soltada?: SoltadaVista }> {
  if (!NUM_I.test(numero)) return no("Esa inscripción no existe.", "That enrollment does not exist.");
  await vencerInsc({ userId, numero });
  const o0 = await leerInscComo({ usuario: userId }, "o.user_id = $1 and o.number = $2", [userId, numero]);
  if (!o0) return no("Esa inscripción no existe.", "That enrollment does not exist.");
  let despues: (() => Promise<void>) | null = null, cambio = false, quedo = false, baja = false, soltada: SoltadaVista | undefined;
  const r = await tx(async (c): Promise<ResI> => {
    await lockN(c, o0.biz);
    await ponerAcceso(c, { usuario: userId });
    const oculto = que !== "cancelar" && que !== "nogracias" ? await ocultoPorElEquipo(c, o0.biz, numero) : null;
    const o = await leerInsc(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o) return no("Esa inscripción no existe.", "That enrollment does not exist.");
    const ya = no("Esta inscripción ya cambió. Actualiza la pantalla.", "This enrollment already changed. Refresh the screen.");
    if (que === "cancelar") {
      if (!VIVAS.includes(o.status)) return ya;
      // Seguridad · S-62 · Se hace lo que la hoja enseñó. Si mientras tanto confirmaron o empezó, no se cancela nada: se dice cómo queda ahora y se vuelve a preguntar.
      const empezado = empezo(o) && !(await negocioSeFue(c, o.biz)); // Decisión DE · si el lugar ya no da servicio, todo vuelve
      const hoy = alCancelarInsc({ k: String(o.det.k), estado: o.status, empezo: empezado, mat: o.mat, pago: o.pay, monto: o.amount ?? o.mat, devuelto: o.refunded ?? 0 });
      const v = (visto && typeof visto === "object" ? visto : {}) as { cents?: unknown; baja?: unknown };
      if (o.detail !== "cancel_req") {
        if (hoy.baja && v.baja !== true) { cambio = true; const h = (await plazosInsc()).baja; return no(`Esto cambió mientras lo mirabas: ya te confirmaron, y ahora se pide la baja. El lugar la confirma o queda a las ${h} horas. Todavía no cancelamos nada.`, `This changed while you were looking: you are confirmed, so now you ask to cancel. The place confirms it, or it goes through after ${h} hours. We have not cancelled anything yet.`); }
        const k = cargoVisto(v.cents, hoy.cents);
        if (!k.vale) { cambio = true; return no(k.msg.es, k.msg.en); }
      }
      // Una membresía (o la semana de la guardería) ya confirmada: se pide la baja con fecha y hora; el lugar la confirma o a las insc_baja_h horas queda (Configuración).
      if (hoy.baja) {
        if (o.detail === "cancel_req") { const h = (await plazosInsc()).baja; return no(`Ya pediste la cancelación. Queda cancelada cuando el lugar la confirme o a las ${h} horas.`, `You already asked to cancel. It is cancelled when the place confirms or after ${h} hours.`); }
        await c.query(`update operations set status_detail = 'cancel_req', details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ cancel_req_at: new Date().toISOString(), prev_detail: o.detail })]);
        await ev(c, o.id, "insc_cancel_req", "user", userId);
        baja = true;
        despues = async () => { await avisarNeg(numero, "biz_insc_cancel_req", { horas: String((await plazosInsc()).baja) }); };
        return { ok: true };
      }
      // Un curso: antes de empezar, la matrícula se devuelve completa; después, se queda con la escuela.
      const tarde = o.status === "confirmed" && empezado;
      const pierde = hoy.cents > 0;
      quedo = pierde;
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = $2, respond_by = null, details = details || $3::jsonb, updated_at = now() where id = $1::bigint`,
        [o.id, o.status === "confirmed" ? (tarde ? "tarde" : "a_tiempo") : "solicitud", JSON.stringify({ perdio: pierde })]);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await soltarCupoVivo(c, o);
      await ev(c, o.id, pierde ? "insc_cx_kept" : "insc_cx", "user", userId, pierde ? { es: "Canceló después de empezar: la matrícula se queda con la escuela", en: "Cancelled after starting: the school keeps the fee" } : undefined);
      // 9v (cuarta tanda) · Lo que de verdad pasó con la matrícula (devolverAlCancelar: hecha · en camino · fallida, que alerta al equipo · liberada · retenida ·
      // nada), en el aviso ({dinero}); nunca «Te devolvemos» sin mirar.
      // 9v (quinta tanda) · Al lugar también lo que pasó (dineroAlNegocio, {dinero} de biz_insc_cx: 0222), nunca «Se le devuelve» con lo decidido; y lo que se
      // queda es lo que queda de la matrícula (una devolución parcial previa ya salió: queda = lo cobrado menos lo devuelto).
      const queda = Math.max(0, (o.amount ?? o.mat) - (o.refunded ?? 0));
      despues = async () => {
        const d = pierde ? null : await devolverAlCancelar(o, { actorId: userId, motivo: "Cancelación antes de empezar", idem: `icx-${numero}`, por: "policy" });
        soltada = vistaSoltada(d); // 26 nov (LAUNCH (2)) · la pantalla dice la retención que no se soltó o que ya estaba cobrada (notaAlSoltar)
        await avisarCliente(numero, "insc_cx", { dinero: dineroAlCancelarCliente(d, pierde ? (queda === o.mat ? { es: `La matrícula de ${usdI(queda)} se quedó con ${o.negocio}.`, en: `The ${usdI(queda)} fee stayed with ${o.negocio}.` }
          : { es: `Lo que quedaba de la matrícula (${usdI(queda)}) se quedó con ${o.negocio}.`, en: `What was left of the fee (${usdI(queda)}) stayed with ${o.negocio}.` }) : undefined) });
        await avisarNeg(numero, "biz_insc_cx", { dinero: conSin(pierde ? (queda === o.mat ? { es: ` La matrícula de ${usdI(queda)} se queda contigo.`, en: ` The ${usdI(queda)} fee stays with you.` }
          : { es: ` Lo que quedaba de la matrícula (${usdI(queda)}) se queda contigo.`, en: ` What was left of the fee (${usdI(queda)}) stays with you.` }) : dineroAlNegocio(d ?? { e: "nada", monto: 0 }), { es: "", en: "" }) });
      };
      return { ok: true };
    }
    if (o.status !== "change_proposed") return ya;
    const p = (await c.query<{ id: string; v: Record<string, unknown> }>(`select id::text, proposed as v from change_proposals where operation_id = $1::bigint and side = 'business' and status = 'open' order by change_proposals.id desc limit 1`, [o.id])).rows[0];
    if (!p) return ya;
    if (que === "nogracias") {
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'alt_no', respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      await soltarCupo(c, { group_id: o.det.alt_group_id });
      await ev(c, o.id, "alt_declined", "user", userId);
      // 9v (quinta tanda) · biz_insc_alt_no no habla del dinero; la retención se mira igual (la que no se soltó alerta hold_stuck) y la pantalla lo dice.
      despues = async () => { soltada = vistaSoltada(await soltarRetencion(o.id, { es: "No le sirvió el otro grupo (el cliente)", en: "The other group did not work (the client)" })); await avisarNeg(numero, "biz_insc_alt_no"); };
      return { ok: true };
    }
    if (oculto) return oculto === "negocio" ? { ok: false, msg: textoParte("negocio", "cliente") } : no("To'Latino está revisando este servicio: por ahora no se puede aceptar. No se cobró nada. Puedes esperar o cancelar gratis.", "To'Latino is reviewing this service: for now it cannot be accepted. Nothing was charged. You can wait or cancel for free."); // S-46
    const cerrado = await negocioNoRecibeNinos(c, o.biz); // Seguridad · S-36
    if (cerrado) return no(cerrado.es, cerrado.en);
    if (o.mat > 0 && o.pay !== "held") return no("Tu matrícula ya no está retenida. Elige «No me sirve» y pide la inscripción otra vez.", "Your fee is no longer held. Choose “Doesn’t work” and request again.");
    const v = p.v;
    await c.query(`update operations set status = 'confirmed', confirmed_at = now(), respond_by = null, scheduled_at = (($2::date + make_interval(mins => $3::int)) at time zone $4), details = details || $5::jsonb, updated_at = now() where id = $1::bigint`,
      [o.id, v.starts_on, v.start_min ?? 480, o.tz, JSON.stringify({ group_id: v.group_id ?? null, alt_group_id: null, group: v.label, starts_on: v.starts_on, ends_on: v.ends_on ?? null, start_min: v.start_min ?? null, dows: v.dows ?? [], ...(v.franja ? { franja: v.franja } : {}) })]);
    await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
    await ev(c, o.id, "alt_accepted", "user", userId);
    await porDecir(c, o.id);
    despues = async () => { const lb = v.label as Bi | undefined; await cobrarYDecir(o.id, () => cobrarOperacion(o.id), (d) => avisarNeg(numero, "biz_insc_alt_ok_din", { grupo: lb?.es ? { es: lb.es, en: lb.en || lb.es } : "", dinero: d.negocio })); };
    return { ok: true };
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok ? { ok: true, quedo, baja, ...(soltada ? { soltada } : {}) } : cambio ? { ...r, cambio: true } : r;
}
/* El cupo que ocupa una inscripción viva: el del grupo pedido o, si le propusieron otro, el propuesto. */
export async function soltarCupoVivo(c: PoolClient, o: Pick<Op, "status" | "det">) {
  if (o.status === "change_proposed") await soltarCupo(c, { group_id: o.det.alt_group_id });
  else await soltarCupo(c, o.det);
}

/* ── El lugar: confirmar la baja de una membresía ── */
export async function confirmarBaja(negocio: string, numero: string, actorId: string | null): Promise<ResI> {
  if (!NUM_I.test(numero)) return no("Esa inscripción no existe.", "That enrollment does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResI> => {
    await lockN(c, negocio);
    await ponerAcceso(c, { negocio });
    const o = await leerInsc(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed" || o.detail !== "cancel_req") return no("Esta inscripción ya cambió. Actualiza la pantalla.", "This enrollment already changed. Refresh the screen.");
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'baja', updated_at = now() where id = $1::bigint`, [o.id]);
    await soltarCupo(c, o.det);
    await ev(c, o.id, "insc_cancel_ok", actorId ? "member" : "system", actorId);
    const dFecha = String(o.cxReq ?? new Date().toISOString()).slice(0, 10), fecha: Bi = { es: fechaCorta(dFecha, true), en: fechaCorta(dFecha, false) };
    despues = async () => { await avisarCliente(numero, "insc_cancelada", { fecha }); };
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── El lugar cancela UNA inscripción (motivo obligatorio; devolución completa siempre) ── */
export async function cancelarInscNegocio(negocio: string, numero: string, motivo: string, actorId: string, pagar: boolean): Promise<ResI & { devolucion?: DevCuenta }> {
  const mot = limpio(motivo, 200);
  if (!NUM_I.test(numero)) return no("Esa inscripción no existe.", "That enrollment does not exist.");
  if (mot.length < 4) return no("Escribe el motivo: la persona lo ve.", "Write the reason: the person sees it.");
  let devolucion = sinDevoluciones();
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResI> => {
    await lockN(c, negocio);
    await ponerAcceso(c, { negocio });
    const o = await leerInsc(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed") return no("Esta inscripción ya cambió. Actualiza la pantalla.", "This enrollment already changed. Refresh the screen.");
    const sinPermiso = faltaCobros({ ...o, amount: o.amount ?? o.mat }, pagar); if (sinPermiso) return sinPermiso;
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'negocio', details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ motivoNeg: mot })]);
    await soltarCupo(c, o.det);
    await ev(c, o.id, "insc_biz_cx", "member", actorId, { es: `Canceló el lugar: ${mot}`, en: `Cancelled by the place: ${mot}` });
    despues = async () => { devolucion = contar(devolucion, await devolverYAvisar(o, "insc_biz_cx", mot, actorId, "El lugar canceló", `ibx-${numero}`)); };
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok ? { ok: true, devolucion } : r;
}

/* ── S-46 (decisión IY) · To'Latino cerró el lugar por seguridad ──
   Lo que no ha empezado (sin contestar, con otra fecha propuesta o confirmado) se cancela en la transacción de quien decide (`c`); la devolución completa y el aviso
   van después, uno por uno, con su llave: `terminarInscSeguridad` la llama quien decidió y la repite el barrido hasta que no quede ninguna. Lo que ya empezó sigue. */
const EN_REVISION = `exists (select 1 from businesses bz where bz.id = o.business_id and bz.modules_off->'svc'->>'reason' like 'Pausa por revisión de To''Latino%')`;
const POR_ESTAFA = `(bz.modules_off->'svc'->>'reason' like 'Pausa por revisión de To''Latino%' or bz.modules_off->'svc'->>'reason' like 'Retirado por To''Latino%')`; // otra pausa deja seguir lo ya pedido
const EN_ESPERA = `coalesce((select e.kind from operation_events e where e.operation_id = o.id and e.kind in ('insc_espera', 'insc_sigue') order by e.id desc limit 1), '') = 'insc_espera'`;
// A quien se le pidió esperar no fue: aunque su fecha ya pasara, cuenta como sin empezar.
export const SEG_VIVAS = `o.business_id = $1 and o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') not in ('started', 'cancel_req')
  and (o.status <> 'confirmed' or o.details->>'starts_on' is null or (o.details->>'starts_on')::date >= (select (now() at time zone ci.timezone)::date from cities ci where ci.id = o.city_id) or ${EN_ESPERA})`;
export async function personasInscSeguridad(c: Q, negocio: string): Promise<number> {
  return (await c.query<{ n: number }>(`select count(distinct o.user_id)::int as n from operations o where o.kind = 'enrollment' and ${SEG_VIVAS}`, [negocio])).rows[0]?.n ?? 0;
}
export async function cortarInscSeguridad(c: PoolClient, negocio: string, staffId: string): Promise<number> {
  await lockN(c, negocio);
  await ponerAcceso(c, { equipo: staffId });
  const L = (await c.query<{ num: string }>(`select o.number as num from operations o where o.kind = 'enrollment' and ${SEG_VIVAS} order by o.id for update of o`, [negocio])).rows;
  for (const x of L) {
    const o = (await leerInsc(c, "o.number = $1", [x.num]))!;
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'admin', cancelled_at = now(), cancel_reason = 'cierre_equipo', respond_by = null, details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ segBy: staffId })]);
    await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
    await soltarCupoVivo(c, o);
    await ev(c, o.id, "insc_seg_cx", "system", null, { es: "La canceló To'Latino", en: "Cancelled by To'Latino" });
  }
  await c.query(`update waitlist_entries set status = 'left', updated_at = now() where business_id = $1 and status in ('waiting', 'offered')`, [negocio]);
  return L.length;
}
export async function terminarInscSeguridad(negocio: string | null = null): Promise<number> {
  // Las que menos se han intentado, primero: una que falla no tapa a las demás.
  const L = (await db().query<{ num: string; by: string | null; paso: boolean }>(
    `select number as num, details->>'segBy' as by, details ? 'segPaso' as paso from operations where cancel_reason = 'cierre_equipo' and not (details ? 'segAt') and kind = 'enrollment' and ($1::text is null or business_id = $1)
      order by coalesce((details->>'segN')::int, 0), operations.id limit 100`, [negocio])).rows;
  let n = 0;
  for (const x of L) {
    try {
      const o = await leerInscComo({ sistema: "avisos-insc" }, "o.number = $1", [x.num]);
      if (!o) throw new Error("no se pudo leer");
      const d = await devolverAlCancelar(o, { actorId: x.by, motivo: "La canceló To'Latino", idem: `isg-${x.num}`, por: "admin" });
      // La tarjeta se había cobrado mientras se cancelaba: la vuelta siguiente ya la ve cobrada y la devuelve.
      if (d.e === "cobrada") throw new Error("se cobró mientras se cancelaba");
      // Primero el aviso, con su llave (nunca dos), y después la marca: un corte entre los dos lo repite sin duplicarlo.
      if ((await avisarCliente(x.num, x.paso ? "insc_paso" : "insc_seg_cx", { dinero: dineroAlCancelar(d) }, `isg:${x.num}`)) === false) throw new Error("el aviso no quedó");
      n += (await db().query(`update operations set details = details || jsonb_build_object('segAt', now()), updated_at = now() where number = $1 and not (details ? 'segAt')`, [x.num])).rowCount ?? 0;
    } catch (e) {
      console.error(`[insc seguridad] ${x.num}: se repite en la vuelta siguiente: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
      await db().query(`update operations set details = details || jsonb_build_object('segN', coalesce((details->>'segN')::int, 0) + 1) where number = $1`, [x.num]).catch(() => undefined);
    }
  }
  return n;
}
const falloSeg = (e: unknown) => { console.error("[insc seguridad]", String((e as Error)?.message ?? e).slice(0, 200)); return 0; };
/* S-46 · Iglesias: mientras To'Latino revisa un reporte («Posible estafa»), nadie recibe «Es mañana». A quien tiene su fecha hoy o mañana se le dice que espere; si el
   lugar vuelve, que sigue en pie, o que su fecha pasó (se cancela, vuelve lo pagado y puede pedir otra). Los demás no se enteran del reporte. */
const HOY_C = `(now() at time zone c.timezone)`;
const INICIO = `(o.details->>'starts_on')::date`;
const POR_LLEGAR = `(${INICIO} > ${HOY_C}::date or (${INICIO} = ${HOY_C}::date and coalesce((o.details->>'start_min')::int, 1439) > extract(hour from ${HOY_C}) * 60 + extract(minute from ${HOY_C})))`;
async function esperarRevision(): Promise<number> {
  const E = (await db().query<{ num: string }>(
    `insert into operation_events (operation_id, kind, actor) select o.id, 'insc_espera', 'system'
       from businesses b join operations o on o.business_id = b.id and o.kind = 'enrollment' join cities c on c.id = o.city_id
      where b.modules_off ? 'svc' and o.status = 'confirmed' and o.status_detail is null and ${EN_REVISION} and ${POR_LLEGAR} and ${INICIO} <= ${HOY_C}::date + 1 and not ${EN_ESPERA}
      limit 200 returning (select number from operations x where x.id = operation_id) as num`)).rows;
  for (const x of E) await avisarCliente(x.num, "insc_espera"); // solo Iglesias: insc_fe_espera / insc_fen_espera (tplFe)
  // El lugar volvió: cada una que esperaba.
  const V = (await db().query<{ num: string; biz: string; sigue: boolean }>(
    `select o.number as num, o.business_id as biz, ${POR_LLEGAR} or coalesce((o.details->>'ends_on')::date >= ${HOY_C}::date, false) as sigue
       from operation_events v join operations o on o.id = v.operation_id and o.kind = 'enrollment' join cities c on c.id = o.city_id
      where v.kind = 'insc_espera' and v.at > now() - interval '60 days' and o.status = 'confirmed'
        and not exists (select 1 from operation_events w where w.operation_id = o.id and w.kind in ('insc_espera', 'insc_sigue') and w.id > v.id)
        and not exists (select 1 from businesses bz where bz.id = o.business_id and ${POR_ESTAFA}) order by v.id limit 200`)).rows;
  let n = E.length;
  for (const x of V) {
    const ok = await tx(async (c) => {
      await lockN(c, x.biz);
      await ponerAcceso(c, { sistema: "barrido-insc" });
      const o = await leerInsc(c, "o.number = $1", [x.num], true);
      if (!o || o.status !== "confirmed" || (await c.query(`select 1 from businesses bz where bz.id = $1 and ${POR_ESTAFA}`, [x.biz])).rowCount) return false;
      if (x.sigue) return !!(await c.query(`insert into operation_events (operation_id, kind, actor) select o.id, 'insc_sigue', 'system' from operations o where o.id = $1::bigint and ${EN_ESPERA}`, [o.id])).rowCount;
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'cierre_equipo', details = details || '{"segPaso": true}'::jsonb, updated_at = now() where id = $1::bigint`, [o.id]);
      await soltarCupoVivo(c, o);
      await ev(c, o.id, "insc_paso", "system", null, { es: "Su fecha pasó mientras la confirmábamos", en: "The date passed while we were confirming it" });
      return true;
    });
    if (!ok) continue;
    n++;
    if (x.sigue) await avisarCliente(x.num, "insc_sigue");
  }
  return n;
}

/* ── El grupo no abre: se cancela el grupo con motivo y se devuelve TODO a todos ── */
export async function cancelarGrupo(negocio: string, grupo: string, motivo: string, actorId: string, pagar: boolean): Promise<ResI & { n?: number; devolucion?: DevCuenta }> {
  const mot = limpio(motivo, 200);
  if (!ID.test(grupo)) return no("Ese grupo no existe.", "That group does not exist.");
  if (mot.length < 4) return no("Escribe el motivo: cada persona inscrita lo ve.", "Write the reason: every enrolled person sees it.");
  const L: Op[] = [];
  const r = await tx(async (c): Promise<ResI> => {
    await ponerAcceso(c, { negocio });
    await lockN(c, negocio);
    const g = (await c.query<{ id: string; status: string; marcha: boolean }>(`select g.id::text, g.status, (g.ongoing and g.starts_on <= (now() at time zone ci.timezone)::date) as marcha from class_groups g join cities ci on ci.id = g.city_id where g.id = $1::bigint and g.business_id = $2 for update of g`, [grupo, negocio])).rows[0];
    if (!g || g.status !== "open") return no("Ese grupo ya cambió. Actualiza la pantalla.", "That group already changed. Refresh the screen.");
    if (g.marcha) return no("Ese grupo ya empezó. Si terminó, ciérralo.", "That group already started. If it is over, close it.");
    const ops = (await c.query<{ num: string }>(
      `select number as num from operations where business_id = $1 and kind = 'enrollment' and status = any($3::text[]) and (details->>'group_id' = $2 or details->>'alt_group_id' = $2) for update`, [negocio, grupo, VIVAS])).rows;
    for (const x of ops) L.push((await leerInsc(c, "o.number = $1", [x.num]))!);
    const sinPermiso = faltaCobros(L.map((o) => ({ ...o, amount: o.amount ?? o.mat })), pagar); if (sinPermiso) return sinPermiso; // antes de escribir nada
    await c.query(`update class_groups set status = 'cancelled', cancel_reason = $2, updated_at = now() where id = $1::bigint`, [grupo, mot]);
    for (const o of L) {
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'grupo', respond_by = null, details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ motivoNeg: mot })]);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await ev(c, o.id, "insc_group_cx", "member", actorId, { es: `El grupo no abre: ${mot}`, en: `The group will not open: ${mot}` });
    }
    // Los cupos del grupo cancelado ya no cuentan; la lista de espera de ese grupo se cierra.
    await c.query(`update class_groups set seats_booked = 0, updated_at = now() where id = $1::bigint`, [grupo]);
    await c.query(`update waitlist_entries set status = 'left', updated_at = now() where group_id = $1::bigint and status in ('waiting', 'offered')`, [grupo]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason)
                   select 'user', $1, 'insc.grupo_cancelado', 'class_group', id::text, city_id, null, $3::jsonb, $4 from class_groups where id = $2::bigint`, [actorId, grupo, JSON.stringify({ inscritos: L.length }), mot]);
    // 4eg · «Grupos que no abrieron»: 3 o más en 90 días abren un caso para To'Latino (uno abierto por lugar).
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
                   select 'grupo', 'business', b.id, b.id, b.city_id, 'normal' from businesses b
                    where b.id = $1 and (select count(*) from class_groups g where g.business_id = b.id and g.purpose = 'insc' and g.status = 'cancelled' and g.updated_at > now() - make_interval(days => ${cfgSql("insc_grupos_dias")})) >= ${cfgSql("insc_grupos_n")}
                   on conflict do nothing`, [negocio]);
    return { ok: true };
  });
  if (!r.ok) return r;
  let devolucion = sinDevoluciones();
  for (const o of L) devolucion = contar(devolucion, await devolverYAvisar(o, "insc_grupo_cx", mot, actorId, "El grupo no abrió", `igx-${o.num}`));
  return { ok: true, n: L.length, devolucion };
}

/* ── El lugar marca: empezó · terminó (con certificado) — una inscripción o todo el grupo ──
   La fecha la mira el servidor: ninguna de las dos se marca antes del día en que empieza. Terminar una de mes o de semana suelta su cupo. */
async function terminarInsc(c: PoolClient, o: Op, cert: boolean, actorId: string) {
  const dio = cert && !!o.det.cert;
  await c.query(`update operations set status = 'done', done_at = now(), details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ cert_given: dio })]);
  if (o.det.k === "mes" || o.det.k === "semana") await soltarCupo(c, o.det);
  await ev(c, o.id, dio ? "insc_cert" : "insc_done", "member", actorId);
  return dio;
}
const avisarTermino = async (o: Op, dio: boolean): Promise<void> => { await avisarCliente(o.num, "insc_done", { cert: dio ? { es: ` ${o.det.oficial ? "Tu certificado" : "Tu constancia"} está listo. ¡Felicidades!`, en: ` Your ${o.det.oficial ? "certificate" : "proof of completion"} is ready. Congratulations!` } : "" }); };
export async function marcarInsc(negocio: string, numero: string, que: "empezo" | "termino", actorId: string, cert?: boolean): Promise<ResI> {
  if (!NUM_I.test(numero)) return no("Esa inscripción no existe.", "That enrollment does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResI> => {
    await lockN(c, negocio);
    await ponerAcceso(c, { negocio });
    const o = await leerInsc(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed" || o.detail === "cancel_req") return no("Esta inscripción ya cambió. Actualiza la pantalla.", "This enrollment already changed. Refresh the screen.");
    if (o.det.starts_on && !empezo(o)) return TODAVIA(String(o.det.starts_on));
    if (que === "empezo") {
      if (o.detail === "started") return { ok: true };
      await c.query(`update operations set status_detail = 'started', updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "insc_start", "member", actorId);
      return { ok: true };
    }
    const dio = await terminarInsc(c, o, cert === true, actorId);
    despues = () => avisarTermino(o, dio);
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}
/* Todo el grupo, en UNA transacción. «Terminó» en uno que sigue cada mes o semana es cerrarlo: termina a sus inscritos y su lista de espera. */
export async function marcarGrupo(negocio: string, grupo: string, que: "empezo" | "termino", actorId: string, cert?: boolean): Promise<ResI & { n?: number }> {
  if (!ID.test(grupo)) return no("Ese grupo no existe.", "That group does not exist.");
  const T: { o: Op; dio: boolean }[] = [];
  let n = 0;
  const r = await tx(async (c): Promise<ResI> => {
    await lockN(c, negocio);
    await ponerAcceso(c, { negocio });
    const g = (await c.query<{ status: string; inicio: string; hoy: string; sigue: boolean }>(
      `select g.status, g.starts_on::text as inicio, g.ongoing as sigue, (now() at time zone ci.timezone)::date::text as hoy from class_groups g join cities ci on ci.id = g.city_id where g.id = $1::bigint and g.business_id = $2 and g.purpose = 'insc' for update of g`, [grupo, negocio])).rows[0];
    if (!g || g.status === "cancelled" || g.status === "finished") return no("Ese grupo ya cambió. Actualiza la pantalla.", "That group already changed. Refresh the screen.");
    if (g.inicio > g.hoy) return no(`Ese grupo empieza el ${fechaCorta(g.inicio, true)}.`, `That group starts ${fechaCorta(g.inicio, false)}.`);
    if (que === "empezo" && g.sigue) return { ok: true }; // ya va en marcha: sigue abierto hasta que se cierra
    if (que === "termino") {
      const p = (await c.query<{ n: number }>(`select count(*)::int as n from operations where business_id = $1 and kind = 'enrollment' and status in ('pending', 'change_proposed') and (details->>'group_id' = $2 or details->>'alt_group_id' = $2)`, [negocio, grupo])).rows[0]!.n;
      if (p) return no("Este grupo tiene inscripciones por contestar. Contéstalas primero y luego ciérralo.", "This group has enrollments awaiting a reply. Answer them first, then close it.");
    }
    const ops = (await c.query<{ num: string }>(`select number as num from operations where business_id = $1 and kind = 'enrollment' and status = 'confirmed' and details->>'group_id' = $2 and coalesce(status_detail, '') <> 'cancel_req' order by id for update`, [negocio, grupo])).rows;
    for (const x of ops) {
      const o = (await leerInsc(c, "o.number = $1", [x.num]))!;
      n++;
      if (que === "termino") T.push({ o, dio: await terminarInsc(c, o, cert === true, actorId) });
      else if (o.detail !== "started" && empezo(o)) {
        await c.query(`update operations set status_detail = 'started', updated_at = now() where id = $1::bigint`, [o.id]);
        await ev(c, o.id, "insc_start", "member", actorId);
      }
    }
    await c.query(`update class_groups set status = $2, updated_at = now() where id = $1::bigint`, [grupo, que === "empezo" ? "started" : "finished"]);
    if (que === "termino") {
      await c.query(`update waitlist_entries set status = 'left', updated_at = now() where group_id = $1::bigint and status in ('waiting', 'offered')`, [grupo]);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after)
                     select 'user', $1, 'insc.grupo_terminado', 'class_group', id::text, city_id, null, $3::jsonb from class_groups where id = $2::bigint`, [actorId, grupo, JSON.stringify({ inscritos: n })]);
    }
    return { ok: true };
  });
  if (!r.ok) return r;
  for (const x of T) await avisarTermino(x.o, x.dio);
  return { ok: true, n };
}

/* ── El plan de pagos: la escuela marca «pagó la cuota N» (solo inserción) ── */
export async function marcarCuota(negocio: string, numero: string, n: number, actorId: string): Promise<ResI> {
  const o = await leerInscComo({ negocio }, "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o || !["confirmed", "done"].includes(o.status)) return no("Esta inscripción ya cambió. Actualiza la pantalla.", "This enrollment already changed. Refresh the screen.");
  const t = (await db().query<{ schedule: { n: number; cents: number }[] }>(`select schedule from plan_terms where operation_id = $1::bigint order by version desc limit 1`, [o.id])).rows[0];
  const p = t?.schedule.find((x) => x.n === Math.floor(Number(n)));
  if (!p) return no("Esa cuota no existe.", "That installment does not exist.");
  await db().query(`insert into plan_marks (operation_id, n, cents, marked_by) values ($1::bigint, $2, $3, $4) on conflict (operation_id, n) do nothing`, [o.id, p.n, p.cents, actorId]);
  return { ok: true };
}

/* ── Lista de espera ── */
export async function anotarmeEspera(userId: string, negocio: string, svcId: string, grupo: string | null, banda: string | null): Promise<ResI> {
  if (!ID.test(svcId) || (grupo && !ID.test(grupo)) || (banda && !ID.test(banda))) return no("Revisa y vuelve a intentarlo.", "Check and try again.");
  return tx(async (c): Promise<ResI> => {
    await lockN(c, negocio);
    const x = await contexto(c, negocio), s = x ? await servicio(c, negocio, svcId) : null;
    if (!x || !s) return no("Aquí no hay lista de espera en la app: llama al lugar.", "There is no waitlist in the app here: call the place.");
    const cerrado = x.kn ? await noRecibeNinos(c, x.id, x.kn) : null; // Seguridad · S-36 · antes que «llama al lugar»: se dice el motivo de verdad
    if (cerrado) return no(cerrado.es, cerrado.en);
    if (x.plan !== "pro" || x.llama) return no("Aquí no hay lista de espera en la app: llama al lugar.", "There is no waitlist in the app here: call the place.");
    const cierre = await puertaInsc(negocio, s, c); if (cierre) return no(cierre.msg.es, cierre.msg.en);
    if (x.llama) return no("Aquí no hay lista de espera en la app: llama al lugar.", "There is no waitlist in the app here: call the place.");
    if (grupo && !(await c.query(`select 1 from class_groups where id = $1::bigint and item_id = $2::bigint and status in ('open', 'started')`, [grupo, s.id])).rowCount) return no("Ese grupo ya no está.", "That group is gone.");
    if (banda && !(await c.query(`select 1 from care_openings where id = $1::bigint and business_id = $2 and removed_at is null`, [banda, negocio])).rowCount) return no("Esa edad ya no está.", "That age group is gone.");
    const ok = await c.query(`insert into waitlist_entries (business_id, city_id, item_id, group_id, band_id, user_id) values ($1, $2, $3::bigint, $4::bigint, $5::bigint, $6) on conflict do nothing`, [negocio, x.city, s.id, grupo, banda, userId]);
    if (!ok.rowCount) return no("Ya estás en la lista de espera.", "You are already on the waitlist.");
    return { ok: true };
  });
}
export async function salirEspera(userId: string, id: string): Promise<ResI> {
  if (!ID.test(id)) return no("Esa lista no existe.", "That waitlist does not exist.");
  const u = await db().query(`update waitlist_entries set status = 'left', updated_at = now() where id = $1::bigint and user_id = $2 and status in ('waiting', 'offered')`, [id, userId]);
  return u.rowCount ? { ok: true } : no("Ya no estás en esa lista.", "You are no longer on that list.");
}
/* Ofrecer el cupo libre a la persona de la lista: lo aparta insc_oferta_h horas. Lo hace el lugar, o el barrido con la siguiente cuando una oferta vence. */
export async function ofrecerCupo(negocio: string, entrada: string, actorId: string | null): Promise<ResI> {
  if (!ID.test(entrada)) return no("Esa persona ya no está en la lista.", "That person is no longer on the list.");
  let aviso: { uid: string; negocio: string; fe: boolean; vence: Bi; href: string } | null = null;
  const r = await tx(async (c): Promise<ResI> => {
    await lockN(c, negocio);
    const w = (await c.query<{ id: string; uid: string; item: string; grupo: string | null; banda: string | null; status: string }>(
      `select id::text, user_id::text as uid, item_id::text as item, group_id::text as grupo, band_id::text as banda, status from waitlist_entries where id = $1::bigint and business_id = $2 for update`, [entrada, negocio])).rows[0];
    if (!w || w.status !== "waiting") return no("Esa persona ya no está esperando.", "That person is no longer waiting.");
    const x = await contexto(c, negocio), cerrado = x?.kn ? await noRecibeNinos(c, x.id, x.kn) : null; // Seguridad · S-36
    if (cerrado) return no(cerrado.neg.es, cerrado.neg.en);
    if (!x || x.off.svc || !(await servicio(c, negocio, w.item))) return no("Este servicio no está a la vista ahora: no se puede ofrecer el cupo.", "This service is not showing right now: the spot cannot be offered."); // S-46
    const s = await servicio(c, negocio, w.item);
    const cierre = s && await puertaInsc(negocio, s, c); if (cierre) return no(cierre.neg.es, cierre.neg.en);
    const libres = w.grupo
      ? (await c.query<{ n: number }>(`select greatest(0, seats_total - seats_outside - seats_booked - (select count(*)::int from waitlist_entries z where z.group_id = g.id and z.status = 'offered' and z.offered_until > now()))::int as n from class_groups g where g.id = $1::bigint and g.status in ('open', 'started')`, [w.grupo])).rows[0]?.n ?? 0
      : w.banda ? (await c.query<{ n: number }>(`select greatest(0, openings - (select count(*)::int from waitlist_entries z where z.band_id = o.id and z.status = 'offered' and z.offered_until > now()))::int as n from care_openings o where o.id = $1::bigint and o.removed_at is null`, [w.banda])).rows[0]?.n ?? 0
      : 1; // sin grupo (todavía no hay fechas): la oferta es para pedir el cupo cuando abra
    if (libres < 1) return no("No hay un cupo libre para ofrecer. Sube los cupos en Tu herramienta o espera a que se libere uno.", "There is no free spot to offer. Raise the spots in Your tool or wait for one to free up.");
    const v = (await c.query<{ until: string; until_en: string; neg: string; tz: string }>(
      `update waitlist_entries w set status = 'offered', offered_until = now() + make_interval(hours => ${cfgSql("insc_oferta_h")}), offered_by = $2, updated_at = now() from businesses b join cities ci on ci.id = b.city_id
        where w.id = $1::bigint and b.id = w.business_id returning to_char(w.offered_until at time zone ci.timezone, 'FMHH12:MI AM') || ' del ' || to_char(w.offered_until at time zone ci.timezone, 'FMDD/FMMM') as until, to_char(w.offered_until at time zone ci.timezone, 'FMHH12:MI AM') || ' on ' || to_char(w.offered_until at time zone ci.timezone, 'FMMM/FMDD') as until_en, b.name as neg, ci.timezone as tz`, [w.id, actorId])).rows[0]!;
    aviso = { uid: w.uid, negocio: v.neg, fe: x?.rubro === "fe", vence: { es: v.until, en: v.until_en }, href: `/n/${negocio}/inscribirme?svc=${w.item}${w.grupo ? `&grupo=${w.grupo}` : ""}${w.banda ? `&banda=${w.banda}` : ""}` };
    return { ok: true };
  });
  if (r.ok && aviso) { const a = aviso as { uid: string; negocio: string; fe: boolean; vence: Bi; href: string }; await (await import("./avisos")).avisar(a.uid, a.fe ? tplFe("insc_oferta", true) : "insc_oferta", { ...(a.fe ? {} : { negocio: a.negocio }), vence: a.vence }, { href: a.href, ref: ["waitlist", entrada] }); }
  return r;
}

/* ── El barrido (cada minuto) ── */
export async function vencerInsc(f: { negocio?: string; userId?: string; numero?: string } = {}) {
  const w: string[] = [], a: unknown[] = [];
  if (f.negocio) { a.push(f.negocio); w.push(`o.business_id = $${a.length}`); }
  if (f.userId) { a.push(f.userId); w.push(`o.user_id = $${a.length}::uuid`); }
  if (f.numero) { a.push(f.numero); w.push(`o.number = $${a.length}`); }
  const y = w.length ? ` and ${w.join(" and ")}` : "";
  let n = 0;
  // 1. Sin respuesta a tiempo → SIN RESPUESTA (se suelta el cupo y la matrícula).
  const P = (await db().query<{ num: string; biz: string }>(`select o.number as num, o.business_id as biz from operations o where o.kind = 'enrollment' and o.status in ('pending', 'change_proposed') and o.respond_by < now()${y} limit 200`, a)).rows;
  for (const p of P) {
    const o = await tx(async (c) => {
      await lockN(c, p.biz);
      await ponerAcceso(c, { sistema: "barrido-insc" });
      const o = await leerInsc(c, "o.number = $1", [p.num], true);
      if (!o || !["pending", "change_proposed"].includes(o.status)) return null;
      const alt = o.status === "change_proposed";
      await c.query(alt
        ? `update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'alt_vencida', respond_by = null, updated_at = now() where id = $1::bigint`
        : `update operations set status = 'expired', status_detail = 'sin_respuesta', respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      if (alt) await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await soltarCupoVivo(c, o);
      await ev(c, o.id, "insc_exp", "system", null, alt ? { es: "No respondió al otro grupo", en: "No answer to the other group" } : { es: "El lugar no contestó a tiempo", en: "The place did not reply in time" });
      return o;
    });
    if (!o) continue;
    n++;
    const s = await soltarRetencion(o.id, { es: "La inscripción venció sin respuesta", en: "The enrollment expired without a reply" });
    if (o.status === "pending") await avisarCliente(o.num, "insc_exp", { dev: o.mat ? soltadaO(s, { es: ` Se liberó tu matrícula de ${usdI(o.mat)}.`, en: ` Your ${usdI(o.mat)} fee was released.` }) : { es: " No se cobró nada.", en: " Nothing was charged." } });
    // «Otro grupo / otra fecha» que no contestó: se cancela y se avisa a los dos, una vez (solo quien la cancela avisa; otra pasada ya no la ve).
    else {
      await avisarCliente(o.num, "insc_alt_fin", { dev: o.mat ? soltadaO(s, { es: ` Se liberó tu matrícula de ${usdI(o.mat)}.`, en: ` Your ${usdI(o.mat)} fee was released.` }) : { es: " No se cobró nada.", en: " Nothing was charged." } });
      await avisarNeg(o.num, "biz_insc_alt_fin", { dinero: soloCobros(soltadaO(s, o.mat ? { es: ` Se liberó su matrícula de ${usdI(o.mat)}.`, en: ` Their ${usdI(o.mat)} fee was released.` } : { es: " No se cobró nada.", en: " Nothing was charged." }, "negocio")) });
    }
  }
  // S-46 · Lo que está en revisión o en espera no empieza ni termina solo (pasos 2 y 4): primero se le dice a la persona en qué quedó.
  if (!w.length) n += (await esperarRevision().catch(falloSeg)) + (await terminarInscSeguridad().catch(falloSeg));
  // 2. Empieza: el día de inicio, una inscripción confirmada pasa a EN CURSO (y el grupo a «empezó»).
  const E = (await db().query<{ id: string }>(
    `update operations o set status_detail = 'started', updated_at = now() from cities c where c.id = o.city_id and o.kind = 'enrollment' and o.status = 'confirmed' and o.status_detail is null
        and coalesce(o.details->>'fecha', '') <> 'true' and (o.details->>'starts_on') is not null and (o.details->>'starts_on')::date <= (now() at time zone c.timezone)::date and not ${EN_REVISION} and not ${EN_ESPERA}${y} returning o.id::text`, a)).rows;
  for (const e of E) await db().query(`insert into operation_events (operation_id, kind, actor) values ($1::bigint, 'insc_start', 'system')`, [e.id]);
  n += E.length;
  if (!w.length) await db().query(`update class_groups g set status = 'started', updated_at = now() from cities c where c.id = g.city_id and g.purpose = 'insc' and g.status = 'open' and not g.ongoing and g.starts_on <= (now() at time zone c.timezone)::date`);
  // 3. Mañana empiezas: un recordatorio, una sola vez.
  const R = (await db().query<{ id: string; num: string }>(
    `select o.id::text, o.number as num from operations o join cities c on c.id = o.city_id where o.kind = 'enrollment' and o.status = 'confirmed' and o.status_detail is null
        and (o.details->>'starts_on')::date = (now() at time zone c.timezone)::date + 1 and not ${EN_REVISION} and not exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'insc_remind')${y} limit 200`, a)).rows;
  for (const r of R) {
    const ok = await db().query(`insert into operation_events (operation_id, kind, actor) select $1::bigint, 'insc_remind', 'system' where not exists (select 1 from operation_events where operation_id = $1::bigint and kind = 'insc_remind')`, [r.id]);
    if (ok.rowCount) await avisarCliente(r.num, "insc_empieza");
  }
  // 4. Terminó: 7 días después del fin si nadie lo marcó (una sesión suelta, al día siguiente). Las membresías siguen hasta que se cancelan; una semana con fecha de fin (campamento) sí termina.
  const T = (await db().query<{ id: string; num: string }>(
    `update operations o set status = 'done', done_at = now(), status_detail = 'sin_marcar', updated_at = now() from cities c where c.id = o.city_id and o.kind = 'enrollment' and o.status = 'confirmed'
        and coalesce(o.status_detail, '') <> 'cancel_req' and (o.details->>'k' in ('curso', 'clase', 'hora') or (o.details->>'k' = 'semana' and o.details->>'ends_on' is not null))
        and coalesce((o.details->>'ends_on')::date + 7, (o.details->>'starts_on')::date + 1) <= (now() at time zone c.timezone)::date and not ${EN_REVISION} and not ${EN_ESPERA}${y} returning o.id::text, o.number as num`, a)).rows;
  for (const t of T) { await db().query(`insert into operation_events (operation_id, kind, actor) values ($1::bigint, 'insc_done', 'system')`, [t.id]); await avisarCliente(t.num, "insc_done"); }
  n += T.length;
  if (!w.length) await db().query(`update class_groups g set status = 'finished', updated_at = now() from cities c where c.id = g.city_id and g.purpose = 'insc' and g.status = 'started' and not g.ongoing and coalesce(g.ends_on + 7, g.starts_on + 1) <= (now() at time zone c.timezone)::date`);
  // 5. La baja pedida de una membresía: a las insc_baja_h horas queda cancelada sola, con su constancia.
  const B = (await db().query<{ num: string; biz: string }>(`select o.number as num, o.business_id as biz from operations o where o.kind = 'enrollment' and o.status = 'confirmed' and o.status_detail = 'cancel_req' and (o.details->>'cancel_req_at')::timestamptz < now() - make_interval(hours => ${cfgSql("insc_baja_h")})${y} limit 200`, a)).rows;
  for (const b of B) { const r = await confirmarBaja(b.biz, b.num, null); if (r.ok) n++; }
  // 6. Ofertas de la lista de espera vencidas → se ofrece a la siguiente si sigue habiendo cupo.
  if (!f.userId && !f.numero) {
    const O = (await db().query<{ biz: string; item: string; grupo: string | null; banda: string | null }>(
      `update waitlist_entries w set status = 'expired', updated_at = now() where w.status = 'offered' and w.offered_until < now()${f.negocio ? " and w.business_id = $1" : ""}
       returning w.business_id as biz, w.item_id::text as item, w.group_id::text as grupo, w.band_id::text as banda`, f.negocio ? [f.negocio] : [])).rows;
    for (const o of O) {
      const sig = (await db().query<{ id: string }>(`select id::text from waitlist_entries where item_id = $1::bigint and group_id is not distinct from $2::bigint and band_id is not distinct from $3::bigint and status = 'waiting' order by waitlist_entries.id limit 1`, [o.item, o.grupo, o.banda])).rows[0];
      if (sig) await ofrecerCupo(o.biz, sig.id, null).catch(() => undefined);
    }
    n += O.length;
  }
  return n;
}

/* ── Vistas ── */
export type InscVista = {
  gratis: boolean; // 0536 · el negocio marcó el servicio «Gratis»
  // 9v · Las devoluciones que no están hechas: en camino o que no salieron (cobros › devolucionesDe).
  devolucion: { camino: number; fallida: number };
  numero: string; estado: string; detalle: string | null; rubro: RubroInsc; k: KindInsc; svc: Bi; grupo: Bi | null; inicio: string | null; fin: string | null; cuando: Bi;
  para: Para; nivel: Nivel | null; equipo: string | null; precio: number; mat: number; matLocal: number; pago: string | null; monto: number; devuelto: number; plan: { cal: { n: number; cents: number; due: string }[]; pagadas: number[]; texto: Bi } | null;
  cert: Bi | null; oficial: boolean; certDado: boolean; contrato: number; salir: number; inscripcion: number | null; g1: boolean; vence: string | null; alt: { label: Bi; inicio: string } | null; perdio: boolean;
  cancelo: string | null; enEspera: boolean; motivoNeg: string | null; bajaPedida: string | null; negocio: { id: string; nombre: string; foto: string | null; telefono: string | null; direccion: string | null; alConfirmar: boolean };
  nino: { nombre: string } | null; enviada: string; pasos: { k: string; t: Bi; hecho: boolean }[]; resena: boolean; hoy: string;
  // 4ie · Iglesias: fecha deseada y franja, neutro (consejería) y la fecha propuesta.
  fecha: boolean; franja: string | null; neutro: boolean; altFranja: string | null; plazos: PlazosInsc;
  sigue: string | null; // Ni-1 · «¿Sigue viniendo?»: hasta qué día se espera la respuesta (lib/ninos-sigue.ts)
};
export async function inscVista(userId: string, numero: string): Promise<InscVista | null> {
  if (!NUM_I.test(numero)) return null;
  await vencerInsc({ userId, numero });
  const o = await leerInscComo({ usuario: userId }, "o.user_id = $1 and o.number = $2", [userId, numero]);
  if (!o) return null;
  return vista(o, true);
}
async function vista(o: Op, cliente: boolean): Promise<InscVista> {
  const x = (await db().query<{ foto: string | null; phone: string | null; address: string | null; alConfirmar: boolean; vence: string | null; cxr: string | null; espera: boolean; mn: string | null; resena: boolean }>(
    `select ${FOTO_NEG("b")} as foto, b.phone, case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end as address, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar",
            o.respond_by::text as vence, o.cancel_reason as cxr, coalesce((select e.kind from operation_events e where e.operation_id = o.id and e.kind in ('insc_espera', 'insc_sigue') order by e.id desc limit 1), '') = 'insc_espera' as espera, o.details->>'motivoNeg' as mn,
            exists (select 1 from reviews r where r.operation_id = o.id) as resena
       from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint`, [o.id])).rows[0]!;
  const t = (await db().query<{ schedule: { n: number; cents: number; due: string }[]; text: Bi }>(`select schedule, text from plan_terms where operation_id = $1::bigint order by version desc limit 1`, [o.id])).rows[0];
  const pagadas = t ? (await db().query<{ n: number }>(`select n from plan_marks where operation_id = $1::bigint order by n`, [o.id])).rows.map((r) => r.n) : [];
  const alt = o.status === "change_proposed" ? (await db().query<{ v: { label: Bi; starts_on: string; franja?: string } }>(`select proposed as v from change_proposals where operation_id = $1::bigint and status = 'open' order by id desc limit 1`, [o.id])).rows[0]?.v : null;
  const nino = cliente && o.det.for === "hijo" ? await (await import("./ninos-privado")).leerNino(o.id, { usuario: o.uid }) : null;
  const k = o.det.k as KindInsc, memb = k === "mes" || k === "semana";
  const conf = o.status === "confirmed" || o.status === "done", enCurso = o.status === "done" || o.detail === "started";
  return {
    numero: o.num, estado: o.status, detalle: o.detail, rubro: o.det.rubro as RubroInsc, k, svc: o.det.svc as Bi, grupo: (o.det.group as Bi) ?? null, inicio: (o.det.starts_on as string) ?? null,
    fin: (o.det.ends_on as string) ?? null, cuando: { es: cuandoInsc(o.det, true).replace(/^ · /, ""), en: cuandoInsc(o.det, false).replace(/^ · /, "") },
    para: o.det.for as Para, nivel: (o.det.level as Nivel) ?? null, equipo: (o.det.team_name as string) ?? null, precio: Number(o.det.price_cents ?? 0), gratis: o.det.gratis === true, mat: o.mat,
    matLocal: o.mat ? 0 : Number(o.det.mat_cents ?? 0), pago: pagoDicho(o.status, o.pay, o.codigo), monto: o.amount ?? o.mat, devuelto: o.refunded ?? 0,
    devolucion: await devolucionesDe(o.id),
    plan: t ? { cal: t.schedule, pagadas, texto: t.text } : null, cert: (o.det.cert as Bi) ?? null, oficial: !!o.det.oficial, certDado: !!o.det.cert_given,
    contrato: Number(o.det.contract_m ?? 0), salir: Number(o.det.cancel_fee_cents ?? 0), inscripcion: o.det.signup_cents == null ? null : Number(o.det.signup_cents), g1: !!o.det.g1, vence: x.vence, alt: alt ? { label: alt.label, inicio: alt.starts_on } : null,
    perdio: !!o.det.perdio, cancelo: x.cxr, enEspera: o.status === "confirmed" && x.espera, motivoNeg: x.mn, bajaPedida: o.detail === "cancel_req" ? o.cxReq : null,
    negocio: { id: o.biz, nombre: o.negocio, foto: x.foto, telefono: x.phone, direccion: x.address, alConfirmar: x.alConfirmar }, nino: nino ? { nombre: nino.nombre } : null, enviada: o.sent,
    pasos: [
      { k: "enviada", t: { es: "Enviada", en: "Sent" }, hecho: true },
      { k: "confirmada", t: { es: "Confirmada", en: "Confirmed" }, hecho: conf },
      { k: "curso", t: memb ? { es: "Activa", en: "Active" } : { es: "En curso", en: "In progress" }, hecho: enCurso },
      // CAT-26 · Una mensual o semanal sigue mes a mes: no camina hacia «Cancelada» ni «Terminada»; la que la escuela cerró sí dice «Terminada».
      ...(!memb || o.status === "done" ? [{ k: "terminada", t: { es: "Terminada", en: "Finished" }, hecho: o.status === "done" }] : []),
    ],
    resena: x.resena, hoy: o.hoy, fecha: !!o.det.fecha, franja: (o.det.franja as string) ?? null, neutro: !!o.det.neutro, altFranja: alt?.franja ?? null,
    plazos: await plazosInsc(), sigue: o.status === "confirmed" && o.detail !== "cancel_req" && o.det.sigue_q ? await (await import("./ninos-sigue")).sigueHasta(String(o.det.sigue_q), await (await import("./zona-servidor")).zonaDeNegocio(o.biz)) : null,
  };
}

export { avisarCliente, avisarNeg }; // los usa lib/ninos-sigue.ts

/* Seguridad · S-99 · Guardián inscripcionReservadaAlEquipo. */
const INSC_TAPADA = { es: "Inscripción", en: "Enrollment" };
const TAPADO = { tapada: true, svc: INSC_TAPADA, grupo: null, inicio: null, para: "yo", nivel: null, equipo: null, mat: 0, pago: null } as const;
const paraEquipo = <T extends object>({ reservada, ...x }: T & { reservada: boolean }) => (soloLectura() && reservada ? { ...x, ...TAPADO, libres: null } : { ...x, tapada: false }) as unknown as T & { tapada: boolean };
/* Su línea de tiempo: solo lo que habla de si entró y sigue. Es la lista de lo que SÍ sale. */
const PASOS_QUE_SALEN = new Set(["insc_sent", "insc_ok", "insc_no", "insc_alt", "alt_accepted", "alt_declined", "insc_exp", "insc_cx", "insc_cx_kept", "insc_biz_cx", "insc_seg_cx", "insc_start", "insc_done", "insc_cancel_req", "insc_cancel_ok"]);

/* Seguridad · S-99 · Los grupos en la vista del equipo. También lib/edu.ts. */
export async function gruposTapados(negocio: string): Promise<boolean> {
  if (!soloLectura()) return false;
  if ((await contexto(db(), negocio))?.neutro !== false) return true; // sin poder saberlo, tapados
  return (await db().query<{ si: boolean }>(`select exists (select 1 from operations o where o.business_id = $1 and o.kind = 'enrollment' and ${OPERACION_DELICADA("o")}) as si`, [negocio])).rows[0]?.si !== false;
}

/* Panel › Hoy e Inscripciones. */
export type FilaInsc = { tapada: boolean; numero: string; estado: string; detalle: string | null; cliente: string; svc: Bi; grupo: Bi | null; inicio: string | null; para: Para; nivel: Nivel | null; equipo: string | null;
  mat: number; pago: string | null; vence: string | null; libres: number | null; enviada: string; bajaPedida: string | null };
const FILA = `select /* pantalla */ o.number as numero, o.status as estado, o.status_detail as detalle, coalesce(nullif(u.first_name, ''), 'Cliente') as cliente, o.details->'svc' as svc, o.details->'group' as grupo,
                     o.details->>'starts_on' as inicio, o.details->>'for' as para, o.details->>'level' as nivel, o.details->>'team_name' as equipo, o.deposit_cents as mat, o.pay_status as pago,
                     o.respond_by::text as vence, o.sent_at::text as enviada, o.details->>'cancel_req_at' as "bajaPedida",
                     (select greatest(0, g.seats_total - g.seats_outside - g.seats_booked) from class_groups g where g.id = entero_o_nulo(o.details->>'group_id')) as libres, ${OPERACION_DELICADA("o")} as reservada
                from operations o join users u on u.id = o.user_id and o.kind = 'enrollment'`;
export type GrupoPanel = { id: string; svc: Bi; label: Bi; inicio: string; fin: string | null; estado: string; total: number; fuera: number; ocupados: number; libres: number; inscritos: number; espera: number; sigue: boolean; dinero: boolean };
export type EsperaPanel = { tapada?: boolean; id: string; cliente: string; svc: Bi; grupo: Bi | null; estado: string; vence: string | null; desde: string; libres: number | null };
export type InscPanel = { gruposTapados: boolean; esperan: FilaInsc[]; bajas: FilaInsc[]; activas: FilaInsc[]; grupos: GrupoPanel[]; espera: EsperaPanel[]; hoy: string; plazos: PlazosInsc };
export async function inscPanel(negocio: string): Promise<InscPanel> {
  await vencerInsc({ negocio });
  const hoy = (await db().query<{ hoy: string }>(`select (now() at time zone ci.timezone)::date::text as hoy from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0]?.hoy ?? "";
  const F = (await db().query<FilaInsc & { reservada: boolean }>(`${FILA} where o.business_id = $1 and o.kind = 'enrollment' and o.status in ('pending', 'change_proposed', 'confirmed') order by o.respond_by nulls last, o.sent_at limit 300`, [negocio])).rows.map((x) => paraEquipo<FilaInsc>(x));
  const grupos = (await db().query<GrupoPanel>(
    `select g.id::text, i.name as svc, g.label, g.starts_on::text as inicio, g.ends_on::text as fin, g.status as estado, g.ongoing as sigue, g.seats_total as total, g.seats_outside as fuera, g.seats_booked as ocupados,
            greatest(0, g.seats_total - g.seats_outside - g.seats_booked) as libres,
            (select count(*)::int from operations o where o.business_id = g.business_id and o.kind = 'enrollment' and o.status = 'confirmed' and o.details->>'group_id' = g.id::text) as inscritos,
            exists (select 1 from operations o where o.business_id = g.business_id and o.kind = 'enrollment' and o.status = 'confirmed' and o.details->>'group_id' = g.id::text and o.pay_status in ('held', 'captured', 'partially_refunded')) as dinero,
            (select count(*)::int from waitlist_entries w where w.group_id = g.id and w.status in ('waiting', 'offered')) as espera
       from class_groups g join items i on i.id = g.item_id where g.business_id = $1 and g.status in ('open', 'started') order by g.starts_on, g.id limit 100`, [negocio])).rows;
  const espera = (await db().query<EsperaPanel>(
    `select /* pantalla */ w.id::text, coalesce(nullif(u.first_name, ''), 'Cliente') as cliente, i.name as svc, coalesce(g.label, o.label) as grupo, w.status as estado, w.offered_until::text as vence, w.created_at::text as desde,
            case when g.id is not null then greatest(0, g.seats_total - g.seats_outside - g.seats_booked) when o.id is not null then o.openings end as libres
       from waitlist_entries w join users u on u.id = w.user_id join items i on i.id = w.item_id left join class_groups g on g.id = w.group_id left join care_openings o on o.id = w.band_id
      where w.business_id = $1 and w.status in ('waiting', 'offered') order by w.id limit 100`, [negocio])).rows;
  // Seguridad · S-99
  const lugar = soloLectura() && (await contexto(db(), negocio))?.neutro !== false;
  if (lugar) for (const w of espera) Object.assign(w, { tapada: true, svc: { es: "Lista de espera", en: "Waitlist" }, grupo: null, libres: null });
  const tapados = await gruposTapados(negocio);
  return { gruposTapados: tapados, esperan: F.filter((x) => x.estado === "pending" || x.estado === "change_proposed"), bajas: F.filter((x) => x.detalle === "cancel_req"), activas: F.filter((x) => x.estado === "confirmed" && x.detalle !== "cancel_req"), grupos: tapados ? [] : grupos, espera, hoy, plazos: await plazosInsc() };
}
/* El detalle en el panel: los datos del niño SOLO aquí, para el negocio de esa inscripción, y cada vista queda en la auditoría. */
export type InscDetalle = InscVista & { tapada: boolean; dicho: string | null /* el pago como se dice (pagoDicho) */; cliente: string; nota: string | null; ninoPanel: { nombre: string; edad: number | null; grado: string | null; escuela: string | null; nota: string | null } | null;
  historial: { at: string; kind: string; note: Bi | null }[]; otros: { id: string; label: Bi; inicio: string; libres: number }[]; fechas: string[]; notaPrivada: boolean; tutor: string | null; noRecibe: Bi | null; pideCobros?: boolean /* S-148 · sin Cobros: cancelarla devuelve dinero (sin-cobros.ts) */ };
export async function inscDetalle(negocio: string, numero: string, actorId: string): Promise<InscDetalle | null> {
  if (!NUM_I.test(numero)) return null;
  await vencerInsc({ negocio, numero });
  if (await yaEraDeOtro(negocio, numero)) return null;
  const o = await leerInscComo({ negocio }, "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o) return null;
  const v = await vista(o, false);
  if (soloLectura() && (await db().query<{ si: boolean }>(`select ${OPERACION_DELICADA("o")} as si from operations o where o.id = $1::bigint`, [o.id])).rows[0]?.si !== false) {
    const pasos = (await db().query<{ at: string; kind: string }>(`select at::text, kind from operation_events where operation_id = $1::bigint order by operation_events.at, id`, [o.id])).rows;
    return { ...v, ...TAPADO, k: "clase", cuando: { es: "", en: "" }, fin: null, pasos: [], precio: 0, gratis: false, matLocal: 0, monto: 0, devuelto: 0, devolucion: { camino: 0, fallida: 0 }, plan: null, cert: null, oficial: false, certDado: false, contrato: 0, salir: 0, inscripcion: null, g1: false,
      dicho: null, alt: null, perdio: false, cancelo: null, motivoNeg: null, nino: null, fecha: false, franja: null, altFranja: null, neutro: true, sigue: null, cliente: o.cliente ?? "Cliente", nota: null, ninoPanel: null, notaPrivada: false, tutor: null, otros: [], fechas: [], noRecibe: null,
      historial: pasos.filter((e) => PASOS_QUE_SALEN.has(e.kind)).map((e) => ({ ...e, note: null })) };
  }
  let ninoPanel: InscDetalle["ninoPanel"] = null;
  if (o.det.for === "hijo") {
    ninoPanel = await (await import("./ninos-privado")).leerNino(o.id, { negocio, actor: actorId }); // la vista queda en la auditoría (Ni-1)
  }
  // Seguridad · S-36 · Ninguna nota de la persona se abre en la vista del equipo.
  let nota = soloLectura() ? null : (await db().query<{ n: string | null }>(`select customer_note as n from operations where id = $1::bigint`, [o.id])).rows[0]?.n ?? null, notaPrivada = false;
  // La nota de Iglesias y la de «Para otra persona»: cifrada; solo aquí, para ese negocio, y cada vista queda en la auditoría.
  if ((o.det.rubro === "fe" || o.det.for === "otro") && !nota) {
    nota = await (await import("./ninos-privado")).leerNotaFe(o.id, negocio);
    if (nota) { notaPrivada = true; await db().query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $4, 'operation', $2, $3, null, null)`, [actorId, o.num, o.city, o.det.rubro === "fe" ? "insc.ver_nota_fe" : "insc.ver_nota"]); }
  }
  const historial = (await db().query<{ at: string; kind: string; note: Bi | null }>(`select at::text, kind, note from operation_events where operation_id = $1::bigint order by operation_events.at, id`, [o.id])).rows;
  let otros: InscDetalle["otros"] = [];
  if (o.status === "pending" && o.det.group_id) {
    const x = (await contexto(db(), negocio))!, s = await servicio(db(), negocio, String(o.det.item_id), o.id);
    otros = s ? (await grupos(db(), x, s, null)).filter((g) => g.id !== String(o.det.group_id) && g.libres > 0 && !g.empezo).map((g) => ({ id: g.id, label: g.label, inicio: g.inicio, libres: g.libres })) : [];
  }
  return { ...v, tapada: false, pago: o.pay /* el de la base: con él se pide el permiso «Cobros» */, dicho: v.pago, cliente: o.cliente ?? "Cliente", nota, ninoPanel, historial, otros, fechas: o.status === "pending" && o.det.fecha ? fechasFe(o.hoy).slice(0, 21) : [], notaPrivada, tutor: o.det.guardian_at ? String(o.det.guardian_at) : null,
    noRecibe: o.status === "pending" && o.det.rubro === "ninos" ? (await negocioNoRecibeNinos(db(), negocio))?.neg ?? null : null };
}
export const etiquetaInsc = (inicio: string | null, min: number | null, es: boolean) => (inicio ? `${fechaCorta(inicio, es)}${min != null ? ` · ${horaInsc(min)}` : ""}` : "");
