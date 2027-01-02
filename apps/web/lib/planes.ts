import "server-only";
import { diaBi } from "./dos-idiomas";
import { lineaCobro, type CobroPlan } from "./plan-cobro-texto";
import { soloCobros } from "./aviso-dinero";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { cerradoElDia, diasEspeciales } from "./dias-especiales";
import { LOGO_NEG } from "./foto-se-ve";
import { hoyEn } from "./fecha-local";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { REPONEN_SQL } from "./cita-razones";
import { comision } from "./cobros";
import { pasarela } from "./pagos/pasarela";
import { montoVisto, type Montos } from "./monto-visto";
import { fijarTarjeta, noEstaGuardada, tarjetaParaCobrar } from "./tarjeta-viva";

/* Planes recurrentes del Hogar (Fase 4 · bloque 4f-1). Diseño: neg-hogar-plan.js (planForm / planStatus).
   - Día fijo: el N-ésimo día de la semana de cada mes (p. ej. el 2.º martes), en una franja de 2 h desde que abre el negocio.
     Si el servicio dice meses de visita (svc_attrs.vis, p. ej. [10, 4]), solo esos meses (Plan de confort).
   - Hoy no se cobra nada. Primer cobro el día de la primera visita; después cada mes ese mismo día del mes (tope 28).
     El cobro es fuera de sesión con la tarjeta que eligió, con la comisión «plan» y el resto al negocio.
   - Cada visita es una cita confirmada de $0 (la paga el plan) que entra a Hoy: se sigue como cualquier visita (4c) y lo
     que haga falta de más va por «algo más» (4d), con su OK.
   - Saltar la próxima o pausar un mes: no hay visita ni cobro ese mes. Cancelar: no se cobra el mes siguiente.
   - Si el banco rechaza: se reintenta a los 2 y 4 días; al tercer rechazo el plan queda en pausa y se avisa.
   - KG + JP (24 dic) · Los planes de cada mes que se empiezan desde hoy llevan un registro por mes (plan_months, lib/plan-meses.ts) y cobran el día de cada visita: el mes, su visita y su cobro
     salen de ahí (mesesAlDia, cobrarMes, cierreDelMes). Un plan sin filas (vendido antes, o de meses fijos) sigue con las reglas de arriba.
   - Todo lo hace el barrido (idempotente: un cobro por período con `idem`); corre al abrir el plan o el panel. */
type Q = PoolClient | ReturnType<typeof db>;
type Bi = { es: string; en: string };
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; tarjeta?: boolean };
const no = (es: string, en: string, x: { tarjeta?: boolean } = {}): { ok: false; msg: Bi; tarjeta?: boolean } => ({ ok: false, msg: { es, en }, ...x });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, YMD = /^\d{4}-\d{2}-\d{2}$/, NUM = /^PL-\d{1,10}$/;
const TEL = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;
import { usd as money } from "./dinero-comun";
import { ENTORNO } from "./entorno";
import { CON_PRECIO_CATALOGO, CONTROL_OK, PLAN_MENSUAL } from "./visible-publico";
import { abrirMes, alDia, cerrarMesCobrado, conMeses, diaDeCobro, enRevision, estaPagada, filasDelPlan, mesARevision, mesDelCobro, mesPagadoARevision, mesDeVisita, mesLibre, pararSinMarcar, recalcular, visitaDelMes } from "./plan-meses";
import { ARTICULO_PARADO, NEGOCIO_PARADO, PLAN_SIN_SERVICIO, frenarPlan, parteFuera, puedeCobrarNuevo, sinParte, textoParte } from "./partes-vivas";
import { anotarEstados } from "./deposito-comun";
import { PUNTO_CASA, ZONA, type Zona } from "./zona-llega";
import { CASA_SIN_PUNTO, planSinPunto } from "./zona-texto";

/* ── Fechas (en días locales del negocio; las horas van aparte en minutos) ── */
const d2s = (d: Date) => d.toISOString().slice(0, 10);
const s2d = (s: string) => new Date(`${s}T12:00:00Z`);
const addD = (s: string, n: number) => { const d = s2d(s); d.setUTCDate(d.getUTCDate() + n); return d2s(d); };
/* El N-ésimo `dow` del mes (n 1..4). */
function nthDow(y: number, m0: number, dow: number, n: number): string {
  const d = new Date(Date.UTC(y, m0, 1, 12)), off = (dow - d.getUTCDay() + 7) % 7;
  d.setUTCDate(1 + off + (n - 1) * 7);
  return d2s(d);
}
/* La siguiente visita después de `desde` (exclusivo), respetando los meses de visita si los hay. */
export function siguienteVisita(desde: string, dow: number, nth: number, meses: number[] | null): string {
  const d = s2d(desde);
  for (let k = 0; k < 24; k++) {
    const y = d.getUTCFullYear(), m0 = (d.getUTCMonth() + k) % 12, yy = y + Math.floor((d.getUTCMonth() + k) / 12);
    if (meses && !meses.includes(m0 + 1)) continue;
    const f = nthDow(yy, m0, dow, nth);
    if (f > desde) return f;
  }
  return addD(desde, 28);
}
/* La siguiente visita que ya no es de ese mes (una movida puede caer antes del día de su propio mes). */
const visitaOtroMes = (desde: string, dow: number, nth: number, meses: number[] | null): string => { let f = siguienteVisita(desde, dow, nth, meses); while (f.slice(0, 7) === desde.slice(0, 7)) f = siguienteVisita(f, dow, nth, meses); return f; };
/* El mismo día del mes, el mes siguiente (tope 28). */
const mesSiguiente = (s: string, dia: number) => { const d = s2d(s); return d2s(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, dia, 12))); };
/* 23 dic (dinero) · REGLA: lo que estuvo parado no se cobra al volver. La primera fecha de cobro del calendario del plan (su día del mes) que no quede en el
   pasado, contando desde `desde`. Guardián loParadoNoSeCobra; de punta a punta, pruebas/e2e/plan-pausa-sin-atrasos.cjs. */
export const primerCobro = (desde: string, dia: number, hoy: string): string => { let f = desde; while (f < hoy) f = mesSiguiente(f, dia); return f; };
const hoyDe = async (c: Q, city: string) => (await c.query<{ h: string }>(`select (now() at time zone timezone)::date::text as h from cities where id = $1`, [city])).rows[0]!.h;

async function cuentaDe(c: Q, negocio: string): Promise<string | null> {
  const a = (await c.query<{ acct: string }>(`select cuenta as acct from negocio_cuenta_cobro($1) where cobra`, [negocio])).rows[0]?.acct ?? null;
  return pasarela.cuentaUsable(a); // 9 dic (modo por cuenta) · la simulada fuera de producción aunque haya clave; la real, con la clave
}

/* ── Opciones para empezar (días que abre el negocio, las 3 primeras fechas de cada uno y la franja) ── */
export type OpcionesPlan = { dias: { dow: number; m: number; fechas: string[] }[]; meses: number[] | null; precio: number; tarjeta: boolean };
export async function opcionesPlan(negocio: string, svc: string): Promise<OpcionesPlan | null> {
  if (!/^\d{1,18}$/.test(svc)) return null;
  const it = (await db().query<{ cents: number; a: { vis?: number[] } | null; city: string }>(
    `select i.price_cents as cents, i.svc_attrs as a, b.city_id as city from items i join businesses b on b.id = i.business_id
      where i.id = $1::bigint and i.business_id = $2 and i.svc_kind = 'plan' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")} and ${PLAN_MENSUAL("i")} and b.status = 'active'`, [svc, negocio])).rows[0];
  if (!it) return null;
  const hoy = await hoyDe(db(), it.city);
  const H = (await db().query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [negocio])).rows;
  const meses = Array.isArray(it.a?.vis) && it.a!.vis!.length ? it.a!.vis!.filter((m) => m >= 1 && m <= 12) : null;
  // HGR-59 · Con meses fijos la primera visita puede quedar lejos: se busca un año entero. Con visita cada mes, los próximos 60 días.
  const plazo = meses ? 366 : 60, de = await diasEspeciales(db(), negocio, hoy, plazo); // 9n-10 · la primera visita no cae en un feriado, vacaciones ni fuera de temporada
  const dias: OpcionesPlan["dias"] = [];
  for (const dow of [1, 2, 3, 4, 5, 6]) {
    const h = H.find((x) => x.weekday === dow);
    if (!h?.open || !h.ranges?.length) continue;
    const [a, z] = h.ranges[0]!, m = Number(a.slice(0, 2)) * 60 + Number(a.slice(3, 5)), fin = Number(z.slice(0, 2)) * 60 + Number(z.slice(3, 5));
    if (fin && fin - m < 120 && fin > m) continue;
    // Las 3 primeras de ese día (desde mañana), como el N-ésimo del mes (si cae en el 5.º, no se ofrece).
    const fechas: string[] = [];
    for (let i = 1; i < plazo && fechas.length < 3; i++) { const f = addD(hoy, i), d = s2d(f); if (d.getUTCDay() !== dow || d.getUTCDate() > 28) continue; if (meses && !meses.includes(d.getUTCMonth() + 1)) continue; if (cerradoElDia(de, f)) continue; fechas.push(f); }
    if (fechas.length) dias.push({ dow, m, fechas });
  }
  return { dias, meses, precio: it.cents, tarjeta: !!(await cuentaDe(db(), negocio)) };
}

/* ── Empezar el plan ── */
export type PlanIn = { negocio: string; svc: string; fecha: string; nota?: string; acceso?: string; pm: string; clave: string; visto?: unknown };
/* S-48 · `visto` es el precio que enseñó la pantalla (monto-visto.ts). `vigente`: no se contrató y el precio de hoy es ese; `bajo`: se contrató al de hoy, menor. */
export async function empezarPlan(userId: string, f: PlanIn, entorno: string): Promise<Res<{ numero: string; bajo?: number }> & { vigente?: Montos }> {
  if (!UUID.test(String(f?.clave)) || !/^\d{1,18}$/.test(String(f?.svc)) || !YMD.test(String(f?.fecha)) || typeof f.negocio !== "string") return no("Revisa tu plan y vuelve a intentarlo.", "Check your plan and try again.");
  const nota = String(f.nota ?? "").trim().replace(/\s+/g, " ").slice(0, 300), acceso = String(f.acceso ?? "").trim().slice(0, 100);
  if (TEL.test(nota) || TEL.test(acceso)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  if (!/^pm_[A-Za-z0-9_]{3,200}$/.test(String(f.pm))) return no("Elige la tarjeta del plan.", "Choose the plan card.", { tarjeta: true });
  const o = await opcionesPlan(f.negocio, f.svc);
  if (!o) return no("Ese plan ya no está.", "That plan is no longer available.");
  if (!o.tarjeta) return no("Este negocio todavía no cobra planes en la app. Llámalo para empezar.", "This business does not charge plans in the app yet. Call them to start.");
  const dia = o.dias.find((d) => d.fechas.includes(f.fecha));
  if (!dia) return no("Elige la primera visita de las que se ofrecen.", "Pick one of the offered first visits.");
  let numero = "", aviso: { negocio: string; nombre: string; plan: Bi; dia: string; cliente: string | null } | null = null;
  const r = await tx(async (c): Promise<Res<{ numero: string; bajo?: number }> & { vigente?: Montos }> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string }>(`select o.number from operations o where o.user_id = $1 and o.client_key = $2::uuid`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "plan", `${f.negocio}:${f.svc}`); if (cb) return no(cb.es, cb.en); } // Seguridad · S-65
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [f.negocio]);
    if ((await c.query(`select 1 from plan_subscriptions where user_id = $1 and item_id = $2::bigint and status <> 'cancelled'`, [userId, f.svc])).rowCount) return no("Ya tienes este plan.", "You already have this plan.");
    const tv = await tarjetaParaCobrar(userId, f.pm);
    if (!tv.ok) return no(tv.mensaje.es, tv.mensaje.en);
    // Seguridad · S-02 (0466) · tarjeta_viva pregunta por la persona: la transacción la declara si aún no declara a nadie (nunca cambia otra declaración).
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId });
    const own = (await c.query<{ v: boolean }>(`select tarjeta_viva($1::uuid, $2) as v`, [userId, f.pm])).rows[0]?.v;
    if (!own && pasarela.modo() !== "simulador") return no("Esa tarjeta no es tuya.", "That card is not yours.", { tarjeta: true });
    const x = (await c.query<{ name: Bi; cents: number; city: string; bname: string; cl: string | null; tz: string }>(
      `select i.name, i.price_cents as cents, b.city_id as city, b.name as bname, nullif(u.first_name, '') as cl, ci.timezone as tz
         from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id, users u
        where i.id = $1::bigint and u.id = $2 and ${PLAN_MENSUAL("i")}`, [f.svc, userId])).rows[0];
    if (!x) return no("Ese plan ya no está.", "That plan is no longer available."); // H-1b (P3) · dejó de ser de una vez al mes entre elegir y contratar
    const v = montoVisto(f.visto, { total: x.cents });
    if (!v.vale) return { ok: false, msg: v.msg, vigente: v.vigente };
    const casa = (await c.query<{ id: string; dir: string; tenure: string; zona: Zona }>(
      `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure,
              ${ZONA("b", PUNTO_CASA("a"))} as zona
         from user_homes h join user_addresses a on a.id = h.address_id join businesses b on b.id = $2
        where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId, f.negocio])).rows[0];
    if (!casa) return no("Agrega tu casa.", "Add your home.");
    // El plan nace confirmado y se cobra cada mes: solo empieza si se sabe que llega.
    if (casa.zona === "sin_punto_destino") return no(CASA_SIN_PUNTO.es, CASA_SIN_PUNTO.en);
    if (casa.zona === "sin_punto_negocio") { const m = planSinPunto(x.bname); return no(m.es, m.en); }
    if (casa.zona !== "dentro") return no(`Tu casa queda fuera de la zona de ${x.bname}.`, `Your home is outside ${x.bname}'s area.`);
    const fj = await fijarTarjeta(c, userId, f.pm); // POR-2 · tomada hasta guardar el plan
    if (!fj.ok) return no(fj.mensaje.es, fj.mensaje.en, { tarjeta: true });
    const day = s2d(f.fecha).getUTCDate(), nth = Math.min(4, Math.ceil(day / 7)), chargeDay = Math.min(28, day);
    numero = `PL-${(await c.query<{ n: string }>(`select nextval('plan_seq')::text as n`)).rows[0]!.n}`;
    const plan = { svc: x.name, svcId: f.svc, dow: dia.dow, nth, win: dia.m, meses: o.meses, casa: { dir: casa.dir, tenure: casa.tenure } };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       values ($1, 'plan', $2, $3, $4, 'confirmed', ($5::date + make_interval(mins => $6::int)) at time zone $7, $8::jsonb, $9, $9, 'app', now(), now(), $10::uuid, $11) returning id::text`,
      [numero, x.city, f.negocio, userId, f.fecha, dia.m, x.tz, JSON.stringify(plan), x.cents, f.clave, entorno !== "produccion"])).rows[0]!.id;
    const sub = (await c.query<{ id: string }>(
      `insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, home_id, price_cents, dow, nth, window_m, visit_months, charge_day, first_visit_on, next_visit_on, next_charge_on, note, access, payment_method)
       values ($1::bigint, $2, $3, $4, $5::bigint, $6::uuid, $7, $8, $9, $10, $11::smallint[], $12, $13::date, $13::date, $13::date, nullif($14, ''), nullif($15, ''), $16) returning id::text`,
      [op, f.negocio, userId, x.city, f.svc, casa.id, x.cents, dia.dow, nth, dia.m, o.meses, chargeDay, f.fecha, nota, acceso, f.pm])).rows[0]!.id;
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'sent', 'user', $2, $3::jsonb)`, [op, userId, JSON.stringify({ es: "Empezó el plan", en: "Started the plan" })]);
    await cerrarLlave(c, userId, f.clave, "plan", `${f.negocio}:${f.svc}`, { numero }); // Seguridad · S-65
    if (!o.meses) await abrirMes(c, sub); // KG + JP · su primer mes nace con el plan y con su visita, en esta misma transacción
    await crearVisita(c, numero, f.fecha, entorno);
    if (!o.meses) await mesesAlDia(c, { id: sub, numero }, entorno);
    aviso = { negocio: f.negocio, nombre: x.bname, plan: x.name, dia: f.fecha, cliente: x.cl };
    return { ok: true, numero, ...(v.bajo ? { bajo: x.cents } : {}) };
  }).catch((e): Res<{ numero: string; bajo?: number }> => (e as { constraint?: string } | null)?.constraint === "plan_casa_viva" // H-7 (0840) · quitó la casa mientras contrataba: no quedó nada
    ? no("Esa casa ya no está. Elige otra.", "That home is gone. Pick another.") : sinParte("cliente")(e)); // Decisión DE
  if (r.ok && aviso) {
    const a = aviso as { negocio: string; nombre: string; plan: Bi; dia: string; cliente: string | null }, av = await import("./avisos"), diaL = diaBi(a.dia);
    await av.avisar(userId, "plan_activo", { plan: a.plan, negocio: a.nombre, dia: diaL }, { href: `/plan/${r.numero}`, ref: ["plan", r.numero] });
    await av.avisarNegocio(a.negocio, "biz_plan_nuevo", { cliente: a.cliente ?? { es: "Un cliente", en: "A customer" }, plan: a.plan, dia: diaL }, { href: `/panel/${a.negocio}/hoy`, ref: ["plan", r.numero] });
  }
  return r;
}

/* La visita de un plan: una cita confirmada de $0 (la paga el plan) ese día, en la franja. Idempotente por día. */
export async function franjaLibre(c: PoolClient, biz: string, mem: string, fecha: string, m: number, tz: string): Promise<number> {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const R = (await c.query<{ ranges: [string, string][] | null }>(`select ranges from business_hours where business_id = $1 and module = '' and open and weekday = extract(dow from $2::date)::int`, [biz, fecha])).rows[0]?.ranges ?? [];
  const X = (await c.query<{ a: number; z: number }>(`select extract(epoch from o.scheduled_at - ($2::date::timestamp at time zone $3))::int / 60 as a, extract(epoch from o.scheduled_at - ($2::date::timestamp at time zone $3))::int / 60 + coalesce(o.duration_min, 120) + coalesce(o.buffer_min, 0) as z
      from operations o where o.kind = 'appointment' and o.member_id = $1::uuid and o.status in ('pending', 'confirmed', 'change_proposed') and o.scheduled_at > ($2::date::timestamp at time zone $3) - interval '12 hours' and o.scheduled_at < (($2::date + 1)::timestamp at time zone $3)`, [mem, fecha, tz])).rows;
  const cabe = (k: number) => !X.some((x) => k < x.z && x.a < k + 120);
  if (cabe(m)) return m;
  const L: number[] = [];
  for (const [a, z] of R) for (let k = min(a), fin = min(z) || 1440; k + 120 <= fin; k += 30) if (cabe(k)) L.push(k);
  return L.sort((a, b) => Math.abs(a - m) - Math.abs(b - m) || a - b)[0] ?? m;
}
/* HGR-3 · La casa, cómo entrar y si es rentada, tal como las copia una visita del Hogar. La usan el alta de una visita del plan y la visita sin cargo (garantia-plan), que copia la visita
   hecha: si ya se borró cómo entrar y es la misma casa, la del plan (s). Nadie más lee esa nota; guardián direccionDelCliente. */
type Lugar = { casa?: { id?: string | null } | null; acceso?: unknown; accesoNota?: string | null; landlord?: boolean | null };
export function copiaDeLugar(d: Lugar, s: { home: string | null; access: string | null } | null = null) {
  const llave = d.acceso === "llave";
  return { casa: d.casa ?? null, acceso: llave ? "llave" : "casa", accesoNota: llave ? d.accesoNota ?? (s && d.casa?.id === s.home ? s.access : null) ?? null : null, landlord: d.landlord ?? null };
}
async function crearVisita(c: PoolClient, numero: string, fecha: string, entorno: string, repone?: { numero: string; por: MotivoReponer; de: string }): Promise<string | null> {
  const p = (await c.query<{ op: string; biz: string; city: string; uid: string; win: number; fijo: boolean; tz: string; plan: Record<string, unknown>; note: string | null; access: string | null; home: string | null; mes: string | null }>(
    `select o.id::text as op, o.business_id as biz, o.city_id as city, o.user_id::text as uid, s.window_m as win, s.visit_months is not null as fijo, ci.timezone as tz, o.details as plan, s.note, s.access, s.home_id::text as home,
            case when exists (select 1 from plan_months m where m.plan_id = s.id) then coalesce((select plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) from operations v where v.number = $3 and v.kind = 'appointment'), date_trunc('month', $2::date::timestamp)::date)::text end as mes
       from operations o join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = o.city_id where o.number = $1`, [numero, fecha, repone?.numero ?? null])).rows[0];
  if (!p) return null;
  // KG + JP · Con registro por mes, una por mes: si ese mes ya tuvo la suya (aunque la movieran, o alguien la quitara), no nace otra. Solo vuelve la que quitó el sistema al parar el plan.
  if (p.mes && !repone && (await c.query(`select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = $1 and plan_mes_de_visita(v.details, v.scheduled_at, $3) = $2::date
      and not (v.status = 'cancelled' and coalesce(v.cancel_reason, '') in ('plan_pausa', 'plan_sin_cuenta')) limit 1`, [numero, p.mes, p.tz])).rowCount) return null;
  // La que el cliente marcó «No llegó», o la que canceló el negocio, tampoco se vuelve a crear ese día: ya tiene la suya de repuesto (reponerVisita).
  // Y una de repuesto que la persona movió al día de la que toca no se la come: la que toca se crea igual.
  if ((await c.query(`select 1 from operations where kind = 'appointment' and details->>'plan' = $1 and (scheduled_at at time zone $3)::date = $2::date and (status <> 'cancelled' or cancel_reason in ${REPONEN_SQL})
      and ($4 or not (details ? 'repone' or details ? 'otroDia'))`, [numero, fecha, p.tz, !!repone])).rowCount) return null;
  const mem = (await c.query<{ id: string }>(`select id::text from business_members where business_id = $1 and kind = 'owner' and status = 'active' limit 1`, [p.biz])).rows[0]?.id ?? null;
  const pl = p.plan as { svc: Bi; svcId: string; casa: { dir: string; tenure: string } };
  const cita = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
  const det = { rubro: "hogar", svc: pl.svc, svcId: pl.svcId, k: "plan", plan: numero, sel: {}, opts: [], adds: [], sms: true, win: p.win + 120, area: null,
    ...copiaDeLugar({ casa: { id: p.home, dir: pl.casa.dir, tenure: pl.casa.tenure } as Lugar["casa"], acceso: p.access ? "llave" : "casa", accesoNota: p.access, landlord: pl.casa.tenure === "inq" ? true : null }), ...(p.mes ? { mes: p.mes } : {}), ...(repone ? { repone: repone.numero, reponePor: repone.por, reponeDe: repone.de, ...(p.fijo ? { fija: true } : {}) } : {}) };
  // HGR-16 · Esa hora ya es de otra visita de la misma persona del equipo: la franja libre más cercana de ese día. Si el día está lleno, a su hora (el negocio la ve y la mueve).
  const m = mem ? await franjaLibre(c, p.biz, mem, fecha, p.win, p.tz) : p.win;
  if (m !== p.win) det.win = m + 120;
  const op = (await c.query<{ id: string }>(
    `insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, customer_note, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
     values ($1, 'appointment', $2, $3, $4, $5, 'confirmed', ($6::date + make_interval(mins => $7::int)) at time zone $8, 120, 0, $9, $10::jsonb, 0, 0, 0, 'app', now(), now(), gen_random_uuid(), $11) returning id::text`,
    [cita, p.city, p.biz, p.uid, mem, fecha, m, p.tz, p.note, JSON.stringify(det), entorno !== "produccion"])).rows[0]!.id;
    await anotarEstados(c, op); // el tope del estado al aprobar mira los de este momento
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify(repone ? { es: `Visita del plan ${numero}: repone la ${repone.numero}`, en: `Plan visit ${numero}: replaces ${repone.numero}` } : { es: `Visita del plan ${numero}`, en: `Plan visit ${numero}` })]);
  return cita;
}

/* 24 dic (S-88) · Reponer la visita de un plan que no se dio. La llama quien cierra la visita, DENTRO de su transacción y con la cita ya cerrada; decide ella si es de un plan y si toca.
   · 'negocio' | 'nollego' | 'silencio' | 'licencia': no fue culpa de la persona, se repone siempre.
   · 'nadie' («No había nadie», decisión KA): la primera del mes se repone sin costo; la siguiente, o la que ya reponía a otra por lo mismo, cuenta como hecha.
   · La nueva va una semana después a la misma hora (si el negocio cierra ese día, la semana siguiente) y la persona le puede cambiar la hora (cambio-cita › noCambia). El plan sigue igual: ni otro cobro ni otra fecha.
   · Dos llamadas = una sola reposición. Si no se puede (plan en pausa o el negocio ya no recibe), queda en la cita y en una alerta del equipo de dinero: esa visita ya se pagó.
   Guardián visitaDePlanSeRepone. Prueba: pruebas/e2e/plan-visita-repuesta.cjs. */
/* El día del plan al que pertenece una visita: el mes que lleva anotado (con registro por mes), el suyo, o el de la que repone (la reposición es del mes de la original, caiga donde caiga). a: el alias; tz: la zona. */
const DIA_PLAN = (a: string, tz: string) => `coalesce((${a}.details->>'mes')::date, (${a}.details->>'reponeDe')::date, (${a}.scheduled_at at time zone ${tz})::date)`;
/* KG + JP (1271) · ¿Está pagada esta visita? LA regla, una sola: si su mes tiene fila en plan_months, manda la fila (plan-meses › estaPagada); si no (meses fijos, o un plan sin pasar al
   registro por mes), la señal de siempre de quien pregunta (deHoy). Nadie más lee la fila por su cuenta. En SQL, la misma: PAGADA. */
async function pagadaSegun(c: PoolClient, cita: string, deHoy: () => boolean | Promise<boolean>): Promise<boolean> {
  return (await estaPagada(c, cita)) ?? (await deHoy());
}
/* La misma regla dentro de una consulta: s = plan_subscriptions, v = la visita, ci = su ciudad. */
const PAGADA = "coalesce(plan_mes_pagado(s.id, plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone)), s.charges_ok > 0 and (v.scheduled_at at time zone ci.timezone)::date < s.next_charge_on)";
/* KG + JP, pieza 3 · Su mes está en revisión: ni se cobra ni es «pagada», pero nada automático quita ni devuelve su visita (la decide el equipo). En código: plan-meses › enRevision. */
const EN_REVISION = "exists (select 1 from plan_months m where m.plan_id = s.id and m.month = plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) and m.state = 'review')";
async function enRevisionPorVenir(c: PoolClient, plan: string): Promise<string[]> {
  return (await c.query<{ num: string }>(`select v.number as num from operations v join operations o on o.number = $1 and o.kind = 'plan' join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = s.city_id
    where v.kind = 'appointment' and v.details->>'plan' = $1 and v.status in ('pending', 'confirmed') and v.scheduled_at > now() and ${EN_REVISION}`, [plan])).rows.map((v) => v.num);
}
/* Las visitas por venir que no se quitan aunque el plan se salte, se pause, espere o se cancele. Con filas por mes: toda la que está pagada o en revisión, reponga o no. Sin ellas, como siempre:
   las que reponen a una visita cuyo mes SÍ se cobró (y no se devolvió). La de un mes sin cobrar se quita como
   cualquiera. El mes de un cobro va desde su día hasta el siguiente día de cobro del plan (mesSiguiente). En la transacción de quien quita; los pagos se leen declarando quién pide. */
async function repuestasPagadas(c: PoolClient, plan: string): Promise<string[]> {
  const curso = "coalesce(status_detail, '') <> '' and exists (select 1 from plan_months m join plan_subscriptions s on s.id = m.plan_id join operations o on o.id = s.operation_id where o.number = $1)"; // con filas, la que ya va en camino tampoco: se da y se cobra
  const L = (await c.query<{ num: string; de: string | null; curso: boolean }>(`select number as num, case when details ? 'repone' or details ? 'otroDia' then details->>'reponeDe' end as de, ${curso} as curso from operations where kind = 'appointment' and details->>'plan' = $1 and status in ('pending', 'confirmed') and scheduled_at > now()`, [plan])).rows, S: string[] = [];
  let pagado: ((dia: string) => boolean) | null = null;
  for (const v of L) if (v.curso || (await enRevision(c, v.num)) || await pagadaSegun(c, v.num, async () => v.de !== null && (pagado ??= await mesPagado(c, plan))(v.de))) S.push(v.num);
  return S;
}
/* ¿El mes de este día del plan se cobró (y no se devolvió entero)? Un cobro que llegó cuando el plan ya había cambiado no cuenta: lo decide el equipo de dinero. */
async function mesPagado(c: PoolClient, plan: string): Promise<(dia: string) => boolean> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const M = (await c.query<{ desde: string; day: number }>(
    `select coalesce((q.detail->>'next')::date, (p.captured_at at time zone ci.timezone)::date)::text as desde, s.charge_day as day
       from payments p join operations o on o.id = p.operation_id join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = s.city_id
       left join offsession_charges q on q.kind = 'plan' and q.ref_id = s.id::text and q.stripe_pi = p.stripe_payment_intent
      where o.number = $1 and p.kind = 'plan' and p.status in ('captured', 'partially_refunded')
        and not exists (select 1 from money_alerts a where a.kind = 'offsession_unapplied' and a.subject_id = q.idem_key)`, [plan])).rows;
  return (dia) => M.some((m) => dia >= m.desde && dia < mesSiguiente(m.desde, m.day));
}
/* ¿La persona ya pagó esta visita de su plan? Lo dice la fila de su mes; sin fila: en un plan de cada mes, el cobro de su mes de calendario; en uno de meses fijos, el que corre ese día. La que repone a otra es del mes
   de la original. «Cancelar» no la quita: la persona perdería lo que pagó. Solo lee; respeta a quien ya se declaró. */
export async function visitaYaPagada(c: PoolClient, cita: string): Promise<boolean> {
  return pagadaSegun(c, cita, () => pagadaDeHoy(c, cita));
}
async function pagadaDeHoy(c: PoolClient, cita: string): Promise<boolean> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const L = (await c.query<{ dia: string; desde: string; day: number; fijos: boolean }>(
    `select ${DIA_PLAN("v", "ci.timezone")}::text as dia, coalesce((q.detail->>'next')::date, (p.captured_at at time zone ci.timezone)::date)::text as desde, s.charge_day as day, s.visit_months is not null as fijos
       from operations v join operations o on o.number = v.details->>'plan' and o.kind = 'plan' and o.user_id = v.user_id join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = s.city_id
       join payments p on p.operation_id = o.id and p.kind = 'plan' and p.status in ('captured', 'partially_refunded')
       left join offsession_charges q on q.kind = 'plan' and q.ref_id = s.id::text and q.stripe_pi = p.stripe_payment_intent
      where v.number = $1 and v.kind = 'appointment' and not exists (select 1 from money_alerts a where a.kind = 'offsession_unapplied' and a.subject_id = q.idem_key)`, [cita])).rows;
  return L.some((m) => (m.fijos ? m.dia >= m.desde && m.dia < mesSiguiente(m.desde, m.day) : m.dia.slice(0, 7) === m.desde.slice(0, 7)));
}
/* KG · Las visitas por venir de un plan que ya se pagaron: cancelar el plan no las quita (con el negocio ido, ese cobro se devuelve y se quitan todas). */
async function pagadasPorVenir(c: PoolClient, plan: string): Promise<string[]> {
  const L = (await c.query<{ num: string }>(`select number as num from operations where kind = 'appointment' and details->>'plan' = $1 and status in ('pending', 'confirmed') and scheduled_at > now()`, [plan])).rows, S: string[] = [];
  for (const v of L) if ((await enRevision(c, v.num)) || await visitaYaPagada(c, v.num)) S.push(v.num);
  return S;
}
/* HOG-6 · Las mismas, con su día del plan (el de la original si repone a otra) y la fecha en que caen. */
async function pagadasEnPie(c: PoolClient, plan: string): Promise<{ dia: string; fecha: string }[]> {
  return (await c.query<{ dia: string; fecha: string }>(`select ${DIA_PLAN("v", "ci.timezone")}::text as dia, (v.scheduled_at at time zone ci.timezone)::date::text as fecha from operations v join cities ci on ci.id = v.city_id
     where v.kind = 'appointment' and v.number = any($1::text[]) order by v.scheduled_at`, [await pagadasPorVenir(c, plan)])).rows;
}
/* Los meses (AAAA-MM) que un plan de cada mes ya cobró: la misma cuenta que visitaYaPagada. */
async function mesesCobrados(c: PoolClient, plan: string): Promise<Set<string>> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const id = (await c.query<{ id: string }>(`select s.id::text from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [plan])).rows[0]?.id;
  if (id && await conMeses(c, id)) return new Set((await filasDelPlan(c, id)).filter((f) => f.estado === "paid").map((f) => f.mes.slice(0, 7))); // KG + JP · manda la fila: el que se movió o se devolvió ya no cuenta
  return new Set((await c.query<{ mes: string }>(`select to_char(coalesce((q.detail->>'next')::date, (p.captured_at at time zone ci.timezone)::date), 'YYYY-MM') as mes
       from payments p join operations o on o.id = p.operation_id join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = s.city_id
       left join offsession_charges q on q.kind = 'plan' and q.ref_id = s.id::text and q.stripe_pi = p.stripe_payment_intent
      where o.number = $1 and p.kind = 'plan' and p.status in ('captured', 'partially_refunded') and not exists (select 1 from money_alerts a where a.kind = 'offsession_unapplied' and a.subject_id = q.idem_key)`, [plan])).rows.map((x) => x.mes));
}
/* La pausa, la espera de la cuenta o un cambio del plan quitaron la que reponía a otra: la original deja de decir que tiene repuesta (y queda anotada cuál era), para que ninguna
   pantalla prometa una visita que no va a pasar. La llama quien las quita, en su misma transacción. vuelve: la quitó el sistema porque ese mes no se cobraba; si luego se cobra, se
   pone otra (volverRepuestas). No la que quitó la persona al saltar, pausar o cancelar, ni la de un servicio que ya no está (de esa decide el equipo de dinero). */
export const soltarRepuestas = (c: PoolClient, plan: string, vuelve: boolean) => c.query(`update operations o set details = (o.details - 'repuesta') || jsonb_build_object('repuestaQuitada', o.details->>'repuesta', 'repuestaVuelve', $2::boolean)
    from operations x where o.kind = 'appointment' and o.details->>'plan' = $1 and x.number = o.details->>'repuesta' and x.status = 'cancelled' and x.cancel_reason in ('plan_pausa', 'plan_sin_cuenta', 'plan')`, [plan, vuelve]);
const repuestaTarde = (e: unknown) => console.error("[planes] una visita de repuesto no se puso tras el cobro: la pone la siguiente vuelta del plan", e);
/* Y si después ese mes sí se cobra (cambió la tarjeta, el negocio conectó su cuenta), la visita vuelve a ponerse, con su aviso. Una vez; en cada vuelta del plan. */
async function volverRepuestas(x: { id: string; numero: string }): Promise<void> {
  if (!(await db().query(`select 1 from operations where kind = 'appointment' and details->>'plan' = $1 and details->>'repuestaVuelve' = 'true' limit 1`, [x.numero])).rowCount) return;
  const hechas = await tx(async (c) => {
    await candadoCitas(c, x.id);
    if (!(await c.query(`select 1 from plan_subscriptions where id = $1::bigint and status = 'active' for update`, [x.id])).rowCount) return [];
    const L = (await c.query<{ id: string; num: string; de: string; por: MotivoReponer }>(`select o.id::text, o.number as num, ${DIA_PLAN("o", "ci.timezone")}::text as de, o.details->>'repuestaPor' as por
        from operations o join cities ci on ci.id = o.city_id where o.kind = 'appointment' and o.details->>'plan' = $1 and o.details->>'repuestaVuelve' = 'true' order by o.id`, [x.numero])).rows;
    const pagado = await mesPagado(c, x.numero), R: { num: string; rep: Reposicion }[] = [];
    for (const v of L) if (await pagadaSegun(c, v.num, () => pagado(v.de))) {
      await c.query(`update operations set details = details - 'repuestaQuitada' - 'repuestaVuelve' where id = $1::bigint and kind = 'appointment'`, [v.id]);
      R.push({ num: v.num, rep: await reponerVisita(c, v.id, v.por) });
    }
    return R;
  });
  for (const h of hechas) await avisarReposicion(h.num, h.rep, "otro");
}
/* El candado de las citas del negocio de un plan: antes que el plan, el mismo orden que quien cierra una visita y la repone. */
const candadoCitas = (c: PoolClient, subId: string) => c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from plan_subscriptions where id = $1::bigint`, [subId]);
export type MotivoReponer = "negocio" | "nollego" | "silencio" | "licencia" | "nadie";
/* dev / sinCobro (KG + JP, caso 6) · No se pudo reponer y su mes tiene fila: la devolución entera que quedó anotada (la manda avisarReposicion), o el mes que se cerró sin cobro. revisa: no había nadie (o se canceló tarde) y no se pudo reponer: lo decide el equipo. */
export type Reposicion = { repone: string | null; dia: string | null; cuenta: boolean; perdida: boolean; dev?: string; sinCobro?: boolean; revisa?: boolean };
const SIN_PLAN: Reposicion = { repone: null, dia: null, cuenta: false, perdida: false };
/* Los días en que se puede reponer una visita, de semana en semana: por venir, abiertos y sin ser el de la que toca. La misma lista dice antes si se repone y dónde se pone. */
export async function diasParaReponer(c: PoolClient, s: { biz: string; hoy: string; next: string | null }, ymd: string): Promise<string[]> {
  const lejos = Math.round((s2d(ymd).getTime() - s2d(s.hoy).getTime()) / 86_400_000) + 70; // HGR-59 · hasta el último día que se mira (7 semanas después), aunque la visita esté lejos
  const E = await diasEspeciales(c, s.biz, s.hoy, Math.max(90, lejos)), abre = await semanaAbierta(c, s.biz), L: string[] = [];
  let f0 = addD(ymd, 7);
  for (let j = 0; j < 6 && !abre(f0); j++) f0 = addD(f0, 1);
  for (let k = 0, f = f0; k < 8; k++, f = addD(f, 7)) if (f > s.hoy && f !== s.next && abre(f) && !cerradoElDia(E, f)) L.push(f);
  return L;
}
/* Los días de la semana que abre el negocio (sin horario puesto, todos). */
export async function semanaAbierta(c: PoolClient, biz: string): Promise<(ymd: string) => boolean> {
  const S = (await c.query<{ d: number; on: boolean }>(`select weekday as d, open as on from business_hours where business_id = $1 and module = ''`, [biz])).rows;
  return (f) => !S.length || S.some((w) => w.on && w.d === new Date(`${f}T12:00:00Z`).getUTCDay());
}
export async function reponerVisita(c: PoolClient, opId: string, motivo: MotivoReponer): Promise<Reposicion> {
  const plan = (await c.query<{ plan: string | null }>(`select details->>'plan' as plan from operations where id = $1::bigint and kind = 'appointment'`, [opId])).rows[0]?.plan;
  if (!plan) return SIN_PLAN;
  // El plan, tomado: dos cierres de la misma visita o de dos visitas del mismo mes pasan de uno en uno.
  const s = (await c.query<{ id: string; biz: string; city: string; st: string; next: string | null; hoy: string; tz: string; cents: number; negocio: string; pausaMes: boolean; filas: boolean }>(
    `select s.id::text, s.business_id as biz, s.city_id as city, s.status as st, s.next_visit_on::text as next, (now() at time zone ci.timezone)::date::text as hoy, ci.timezone as tz, s.price_cents as cents, b.name as negocio, s.paused_until is not null as "pausaMes", exists (select 1 from plan_months m where m.plan_id = s.id) as filas
       from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id join businesses b on b.id = s.business_id where o.number = $1 for update of s`, [plan])).rows[0];
  const v = (await c.query<{ numero: string; ymd: string; repuesta: string | null; cuenta: boolean; dada: string | null; por: string | null; de: string | null; dia: string | null }>(
    `select o.number as numero, coalesce(o.details->>'reponeDe', case when left(o.details->>'mes', 7) <> to_char(o.scheduled_at at time zone $2, 'YYYY-MM') then o.details->>'mes' end) as de, (o.scheduled_at at time zone $2)::date::text as ymd, o.details->>'repuesta' as repuesta, o.details ? 'cuenta' as cuenta, o.details->>'repuestaPor' as dada, o.details->>'reponePor' as por,
            (select (x.scheduled_at at time zone $2)::date::text from operations x where x.number = o.details->>'repuesta') as dia from operations o where o.id = $1::bigint for update of o`, [opId, s?.tz ?? "UTC"])).rows[0]!;
  if (v.repuesta) return { ...SIN_PLAN, repone: v.repuesta, dia: v.dia };
  if (v.cuenta && motivo === "nadie") return { ...SIN_PLAN, cuenta: true };
  // Su mes es el de la original si ya reponía a otra. La que ya se repuso y se quitó con la pausa (volverRepuestas) no gasta otra.
  if (motivo === "nadie" && s && !v.dada) {
    // KG + JP · Con el plan cancelado o en pausa por la persona no hay dónde reponerla: cuenta.
    const ya = (s.filas && (s.st === "cancelled" || s.pausaMes)) || v.por === "nadie" || !!(await c.query(
      `select 1 from operations o where o.kind = 'appointment' and o.details->>'plan' = $1 and o.id <> $2::bigint and o.details->>'repuestaPor' = 'nadie'
          and date_trunc('month', ${DIA_PLAN("o", "$3")}::timestamp) = date_trunc('month', $4::date::timestamp) limit 1`, [plan, opId, s.tz, v.de ?? v.ymd])).rowCount;
    if (ya) {
      await c.query(`update operations set details = details || '{"cuenta": true}'::jsonb where id = $1::bigint and kind = 'appointment'`, [opId]);
      return { ...SIN_PLAN, cuenta: true };
    }
  }
  // La que repone a una que nadie abrió sigue siendo «la gratis del mes», aunque después la mueva o la cancele el negocio.
  const por = motivo === "nadie" || v.por === "nadie" || v.dada === "nadie" ? "nadie" : motivo;
  let n: string | null = null, dia: string | null = null;
  if (s?.st === "active") {
    // El primer día que sirve, de semana en semana: ya por venir, abierto y sin otra visita del plan (ni la que toca, aunque todavía no esté puesta).
    for (const f of await diasParaReponer(c, s, v.ymd)) {
      if (n) break;
      // Decisión DE · Si el negocio o la persona ya no reciben nada nuevo, la base no deja crear otra: cancelar nunca se frena por eso.
      await c.query("savepoint reponer_visita");
      try { n = await crearVisita(c, plan, f, ENTORNO, { numero: v.numero, por, de: v.de ?? v.ymd }); dia = f; await c.query("release savepoint reponer_visita"); }
      catch (e) { if (!parteFuera(e)) throw e; await c.query("rollback to savepoint reponer_visita"); break; }
    }
  }
  if (n) {
    await c.query(`update operations set details = (details - 'repuestaQuitada' - 'repuestaVuelve') || jsonb_build_object('repuesta', $2::text, 'repuestaPor', $3::text) where id = $1::bigint and kind = 'appointment'`, [opId, n, por]);
    await visitaDelMes(c, s!.id, n); // KG + JP · el cobro de ese mes va con la nueva
    return { ...SIN_PLAN, repone: n, dia };
  }
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'plan_no_replacement', 'system', $2::jsonb)`, [opId, JSON.stringify({ es: "No se pudo reponer sola la visita del plan: el plan está en pausa o el negocio no recibe nada nuevo", en: "The plan visit could not be replaced automatically: the plan is paused or the business is not taking anything new" })]);
  // KG + JP (caso 6) · Su mes tiene fila: pagado, vuelve entero (una vez por pago); sin pagar, se cierra sin cobro. Un pago en duda, o un mes en revisión, lo decide el equipo.
  if (s?.filas) {
    const x = { id: s.id, numero: plan }, mes = await mesDeVisita(c, v.numero), f = mes && (await filasDelPlan(c, s.id)).find((y) => y.mes === mes.mes);
    // «No había nadie» (o se canceló tarde), sin dónde reponerla y con el negocio en pie: ni se devuelve ni se cierra solo. El mes va a revisión y lo decide el equipo.
    if (motivo === "nadie" && f && !(await c.query<{ ido: boolean }>(`select negocio_se_fue($1) as ido`, [s.biz])).rows[0]!.ido) {
      if (f.estado === "review" || (f.estado === "open" ? await mesARevision(c, s.id, f.mes, "nadie_sin_reponer") : f.estado === "paid" && (await mesPagadoARevision(c, s.id, f.mes, "nadie_sin_reponer")))) {
        await c.query(`update operations set details = details - 'repuestaPor' where id = $1::bigint and kind = 'appointment' and details ? 'repuestaPor'`, [opId]);
        return { ...SIN_PLAN, revisa: true };
      }
    }
    if (f?.estado === "open") { await alDia(c, s.id, (fecha) => visitaSiDeja(c, plan, fecha, ENTORNO)); return { ...SIN_PLAN, sinCobro: true }; }
    const dev = f?.estado === "paid" ? await devolverMes(c, x, f.pago!, `Plan ${plan}: la visita ${v.numero} no se dio y no se pudo reponer`) : null;
    if (dev) return { ...SIN_PLAN, dev };
  }
  const perdida = !!s && await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "plan_visit_lost", `visita:${opId}`, { monto: s.cents, negocio: s.biz, ciudad: s.city, detalle: visitaPerdida(plan, s.negocio, v.numero) });
  return { ...SIN_PLAN, perdida };
}
const visitaPerdida = (plan: string, negocio: string, cita: string): Bi => ({ es: `La visita ${cita} del plan ${plan} de ${negocio} no se dio y no se pudo reponer sola. Mira si ese mes ya se cobró y decide si se devuelve o se acuerda otra fecha.`,
  en: `Visit ${cita} of plan ${plan} from ${negocio} did not happen and could not be replaced automatically. Check whether that month was already charged and decide whether to refund it or agree on another date.` });
/* 'otro': la persona dijo «No llegó», o el negocio o el equipo aceptaron volver.
   Después del commit de quien cerró la visita: el aviso a la persona con la fecha de la nueva (o que no se pudo), y al equipo de dinero si no se pudo. {dinero}: lo que pasó con un depósito, si lo hubo. */
export async function avisarReposicion(numero: string, r: Reposicion, motivo: "negocio" | "nadie" | "otro", dinero: Bi | "" = ""): Promise<void> {
  const { AVISOS } = await import("./citas-flujo");
  const nueva = r.dia ? diaLargo(r.dia) : null;
  if (r.dev || r.sinCobro || r.revisa) {
    if (r.dev) await mandarDevolucion(r.dev, { id: "", numero: "" }, false);
    const sigue = await loQuePasa(r);
    await AVISOS.cliente(numero, "plan_no_repone", { sigue });
    await AVISOS.negocio(numero, "biz_plan_no_repone", { sigue });
    return;
  }
  if (motivo === "nadie") await AVISOS.cliente(numero, nueva ? "plan_nadie_repone" : r.cuenta ? "plan_nadie_cuenta" : "plan_nadie_sin", nueva ? { nueva } : {});
  else if (motivo === "otro") await AVISOS.cliente(numero, nueva ? "plan_repone" : "plan_sin_fecha", nueva ? { nueva } : {});
  else await AVISOS.cliente(numero, nueva ? "plan_cx_repone" : "plan_cx_sin", { dinero, ...(nueva ? { nueva } : {}) });
  if (!r.perdida) return;
  const x = (await db().query<{ plan: string; negocio: string; ciudad: string }>(`select o.details->>'plan' as plan, b.name as negocio, o.city_id as ciudad from operations o join businesses b on b.id = o.business_id where o.number = $1`, [numero])).rows[0];
  if (x) await (await import("./dinero-alertas")).avisarAlEquipo("plan_visit_lost", { ciudad: x.ciudad, detalle: visitaPerdida(x.plan, x.negocio, numero) });
}
export const LO_REVISA: Bi = { es: "El equipo de To'Latino revisa si cuenta como hecha y te avisa. Mientras, no se cobra ni se devuelve nada.", en: "The To'Latino team reviews whether it counts as done and lets you know. Meanwhile, nothing is charged or refunded." };
const loQuePasa = async (r: Reposicion, c: Q = db()): Promise<Bi> => {
  if (r.revisa) return LO_REVISA;
  if (!r.dev) return { es: "Ese mes no se cobra.", en: "That month is not charged." };
  const n = money((await c.query<{ n: number }>(`select amount_cents as n from refunds where id = $1::bigint`, [r.dev])).rows[0]?.n ?? 0);
  return { es: `Lo pagado de ese mes (${n}) se devuelve completo a la tarjeta.`, en: `What was paid for that month (${n}) is refunded in full to the card.` };
};
/* «lunes 4 de enero» · «Monday, January 4». */
export const diaLargo = (ymd: string): Bi => { const d = new Date(`${ymd}T12:00:00Z`), F = { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" } as const; return { es: d.toLocaleDateString("es-US", F).split(", ").join(" "), en: d.toLocaleDateString("en-US", F) }; };

/* ── El barrido (idempotente): cobros que tocan, visitas que siguen, pausas que terminan ── */
/* 9t9 · Lo que TOCA hoy (el día de la ciudad del plan): la pausa que terminó, la visita que pasó, el cobro del período (o su reintento), una intención en
   camino y la visita que falta de un plan que cambió en el último día (saltar la próxima la quita y deja la siguiente al barrido). Antes el barrido central
   tomaba 50 planes vivos cualesquiera (sin orden ni filtro): con más de 50, los demás no se cobraban nunca. Cada rama con su índice (0208); el tope deja
   usar el índice y el día exacto de la ciudad decide. Lo más atrasado primero; por tandas sin repetir el mismo plan en la corrida.
   27 nov (LAUNCH 9t9 (4), medido con 1 M de planes: scripts/carga/planes-1m.mjs) · El tope era el día de UTC + 1: con los cobros y las visitas repartidos
   en el mes, eso metía ~100 mil planes de hoy y mañana entre los candidatos, y el planificador (que no sabe cuántos son) recorría los 950 mil planes por su
   llave y TODAS las citas (operations) en secuencial: ~1 s por tanda, y el barrido corre hasta 20 tandas por minuto. Ahora el tope es el día más
   adelantado de las ciudades (nunca deja fuera lo que toca en ninguna: cada ciudad está en ese día o antes) y los candidatos van como una lista
   (= any(array(…))): se buscan por su llave, uno a uno, plan y cita (con 1 M: ~12 ms, ~40 ms con el JIT de fábrica; ningún recorrido secuencial).
   29 nov (LAUNCH 9q, revisión de 0243 (1)) · El cobro (o su intención en camino) de un plan cuyo mes espera al banco del cliente (su verificación pendiente y
   viva) no toca aquí: antes entraba en cada vuelta (su next_charge_on es de hace horas: lo más atrasado, delante de todo) y le preguntaba a Stripe cada
   minuto. Lo mira barrerCobrosFuera (una vez cada MIRAR_BANCO_MIN, después de los cobros de verdad y con tope por vuelta), lo cierra al vencer
   vencerVerificaciones y al confirmar la hoja o el webhook. Esos planes salen de una lista que se arma una vez por consulta (las verificaciones vivas de
   plan son pocas); lo demás del plan (la pausa que terminó, la visita) sigue tocando.
   29 nov (LAUNCH 9q «el negocio sin cuenta de cobro», 0249) · Y el plan que espera la cuenta de cobro de su negocio cuando el negocio ya la tiene
   (siguePorCuenta: sigue como «Reanudar»). Por el índice de los que esperan (plan_subs_espera_cuenta_idx), que son pocos.
   29 nov (revisión de Fable de 7e9b28f, 0251) · «Ya la tiene» es lo mismo que mira cuentaDe ($2: las cuentas que cobran, pasarela.lados(); 9 dic, modo por
   cuenta: fuera de producción con clave, las dos): charges_enabled, la pasarela no apagada y una cuenta de un lado que cobra (acct_sim_ solo en el simulador). Antes bastaba charges_enabled: con una cuenta del modo equivocado, el plan entraba en
   cada vuelta sin hacer nada. Y el plan con avisos debidos de su espera (notice_owed: el proceso se cortó entre decidir y avisar; plan_subs_aviso_debido_idx).
   29 nov (LAUNCH 9q «0249: lo que queda» (1), 0253) · Solo en su turno (notice_next_at: lo pone avisosPlan cuando un intento no queda, cada vez más
   espaciado, cobro-fuera › AVISO_FALLO_ESPERA_MIN): antes un aviso que no quedaba metía el plan en cada vuelta, cada minuto, durante 24 h.
   Decisión DE · Los planes parados por su negocio: se pregunta una vez por negocio (parados, vuelven), no por plan, con plan_subs_parado_negocio_idx.
   KG + JP (1273) · Con registro por mes: el plan al que le cambiaron una visita (month_check_at) y el que está en pausa de un mes o cancelado y todavía debe el mes de una visita que se dio. */
export const TOCA_PLAN = `with h as (select max((now() at time zone timezone)::date) as tope from cities),
       parados as materialized (select distinct business_id from plan_subscriptions where status = 'paused' and pause_reason = 'negocio'),
       vuelven as materialized (select business_id from parados where not negocio_se_fue(business_id)),
       serv as materialized (select w.id from items i join plan_subscriptions w on w.item_id = i.id where i.status = 'hidden' and ${ARTICULO_PARADO("i")} and w.status in ('active', 'paused')
                             union select w.id from businesses b join plan_subscriptions w on w.business_id = b.id where ${NEGOCIO_PARADO("b")} and w.status in ('active', 'paused'))
  select s.id::text, o.number as numero, s.city_id as city from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id
   where s.id = any(array(select id from plan_subscriptions, h where status = 'paused' and paused_until <= h.tope
                  union select w.id from plan_subscriptions w where w.status = 'paused' and w.account_wait_at is not null and $2::text <> 'apagado'
                                                              and exists (select 1 from negocio_cuenta_cobro(w.business_id) a where a.cobra
                                                                                                          and case when left(a.cuenta, 9) = 'acct_sim_' then $2::text in ('simulador', 'ambos') else $2::text in ('stripe', 'ambos') end)
                  union select id from plan_subscriptions where notice_owed is not null and (notice_next_at is null or notice_next_at <= now())
                  union select w.id from vuelven n join plan_subscriptions w on w.business_id = n.business_id where w.status = 'paused' and w.paused_until is null and w.pause_reason = 'negocio'
                  union select w.id from serv v join plan_subscriptions w on w.id = v.id where w.status = 'active'
                  union select w.id from plan_subscriptions w where w.status = 'paused' and w.pause_reason = 'servicio' and w.id not in (select id from serv)
                  union select id from plan_subscriptions, h where status = 'active' and next_visit_on < h.tope
                  union select id from plan_subscriptions, h where status = 'active' and next_charge_on <= h.tope
                  union select ref_id::bigint from offsession_charges where kind = 'plan' and status = 'pending' and ref_id ~ '^[0-9]{1,18}$'
                  union select id from plan_subscriptions where status = 'active' and updated_at > now() - interval '1 day'
                  union select id from plan_subscriptions where month_check_at is not null
                  union select id from plan_subscriptions, h where status in ('paused', 'cancelled') and next_charge_on <= h.tope))
     and (s.status <> 'cancelled' or exists (select 1 from plan_months m where m.plan_id = s.id)) and not (s.id = any($1::bigint[]))
     and ((s.status = 'paused' and s.paused_until <= (now() at time zone ci.timezone)::date)
       or (s.status = 'paused' and s.account_wait_at is not null and $2::text <> 'apagado' and exists (select 1 from negocio_cuenta_cobro(s.business_id) a where a.cobra
                                                                                                          and case when left(a.cuenta, 9) = 'acct_sim_' then $2::text in ('simulador', 'ambos') else $2::text in ('stripe', 'ambos') end))
       or (s.notice_owed is not null and (s.notice_next_at is null or s.notice_next_at <= now()))
       or (s.status = 'paused' and s.paused_until is null and s.pause_reason = 'negocio' and s.business_id in (select business_id from vuelven))
       or (s.status = 'active' and s.id in (select id from serv))
       or (s.status = 'paused' and s.paused_until is null and s.pause_reason = 'servicio' and s.id not in (select id from serv))
       or (s.status = 'active' and s.next_visit_on < (now() at time zone ci.timezone)::date)
       or (((s.status = 'active' and s.next_charge_on <= (now() at time zone ci.timezone)::date and (s.retry_on is null or s.retry_on <= (now() at time zone ci.timezone)::date))
            or exists (select 1 from offsession_charges q where q.kind = 'plan' and q.ref_id = s.id::text and q.status = 'pending'))
           and not (s.id = any(array(select q.ref_id::bigint from offsession_charges q join payment_actions pa on pa.base_idem = q.idem_key || '-cobro'
                                      where q.kind = 'plan' and q.status = 'pending' and q.ref_id ~ '^[0-9]{1,18}$' and pa.status = 'pendiente' and pa.expires_at > now()))))
       or (s.status = 'active' and s.next_visit_on is not null and s.updated_at > now() - interval '1 day'
           and not exists (select 1 from plan_months m where m.plan_id = s.id and m.month = date_trunc('month', s.next_visit_on::timestamp)::date and (m.visit_op is not null or m.state not in ('open', 'paid')))
           and not exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and not (v.details ? 'repone') and (v.status <> 'cancelled' or v.cancel_reason in ${REPONEN_SQL})
                             and (v.scheduled_at at time zone ci.timezone)::date = s.next_visit_on))
       or s.month_check_at is not null
       or (s.next_charge_on <= (now() at time zone ci.timezone)::date and s.fail_count < 3 and (s.retry_on is null or s.retry_on <= (now() at time zone ci.timezone)::date) and (s.status = 'cancelled' or (s.status = 'paused' and s.paused_until is not null))
           and exists (select 1 from plan_months m where m.plan_id = s.id and m.state = 'open')))
   order by least(case when s.status = 'paused' then s.paused_until end, s.next_charge_on, s.next_visit_on) nulls last, s.id
   limit 50`;
export async function barrerPlanes(f: { negocio?: string; userId?: string; numero?: string } = {}, entorno: string = ENTORNO): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("planes");
  type P = { id: string; numero: string; city: string };
  // La app al abrir una página (un plan, un negocio, una persona): todos los suyos, como siempre. El barrido central: solo lo que toca, por tandas.
  if (f.numero || f.negocio || f.userId) {
    const W = f.numero ? "o.number = $1" : f.negocio ? "s.business_id = $1" : "s.user_id = $1";
    const L = (await db().query<P>(`select s.id::text, o.number as numero, s.city_id as city from plan_subscriptions s join operations o on o.id = s.operation_id where ${W} and (s.status <> 'cancelled' or s.next_charge_on is not null or s.month_check_at is not null) order by s.id limit 50`,
      [f.numero ?? f.negocio ?? f.userId])).rows;
    await B.cada(L, (x) => x.numero, (x) => unPlan(x, entorno));
  } else {
    await U.porTandas(B, 50, async (vistos) => (await db().query<P>(TOCA_PLAN, [vistos, pasarela.lados()])).rows, (x) => x.numero, (x) => unPlan(x, entorno), { clave: (x) => x.id });
  }
  B.fin();
}
/* KG + JP · Los meses de un plan al día (plan-meses › alDia), en la transacción de quien llama. false: este plan no lleva registro por mes. */
export async function mesesAlDia(c: PoolClient, x: { id: string; numero: string }, entorno: string): Promise<boolean> {
  // Pagada, vencida y nadie dijo si se dio (caso 6): se repone antes de cuadrar los meses. Sus avisos, con lo que el plan debe.
  const L = (await conMeses(c, x.id)) ? await (await candadoCitas(c, x.id), (await import("./plan-botones")).reponerCalladas(c, x.id)) : [];
  for (const v of L) await debeAvisos(c, x.id, v.num, v.rep.dia ? "plan_repone" : v.rep.dev || v.rep.sinCobro ? "plan_no_repone" : "plan_sin_fecha", v.rep.dia ? "biz_plan_cambio" : "biz_plan_no_repone", v.dia,
    v.rep.dia ? { es: `la visita del ${diaBi(v.dia).es} venció sin marcar y se repone el ${diaBi(v.rep.dia).es}`, en: `the ${diaBi(v.dia).en} visit expired unmarked and is made up on ${diaBi(v.rep.dia).en}` } : v.rep.dev || v.rep.sinCobro ? await loQuePasa(v.rep, c) : { es: "Lo revisa To'Latino.", en: "To'Latino reviews it." }, v.rep.dia);
  return alDia(c, x.id, (fecha) => visitaSiDeja(c, x.numero, fecha, entorno));
}
async function unPlan(x: { id: string; numero: string; city: string }, entorno: string): Promise<void> {
  const hoy = await hoyDe(db(), x.city);
  // 0. 29 nov (0251) · Los avisos que el plan debe de su espera (el proceso se cortó entre decidirla y avisar).
  await avisosPlan(x.id);
  // 1. Pausa que terminó. 29 nov (0249) · O la espera por la cuenta de cobro del negocio, si ya la tiene.
  await volverDePausa(x, hoy);
  await siguePorCuenta(x, hoy);
  // Decisión DE · Si el negocio o la persona se fue, el plan no cobra: queda en pausa con su razón, se da la visita ya pagada y lo que salió hacia Stripe se termina.
  const freno = await frenarPlan(x.id);
  if (freno && !("sigue" in freno)) {
    await planFrenado(x, freno.visita, entorno);
    const camino = await (await import("./cobro-fuera")).enCamino("plan", x.id);
    if (camino) await terminarCobroPlan(camino);
    return;
  }
  if (freno) await seguirPlanDelNegocio(x, hoy);
  // KG + JP · Con registro por mes, todo sale de ahí: los meses y sus visitas al día, y el cobro del que toca.
  if (await tx((c) => mesesAlDia(c, x, entorno))) { await cobrarMes(x.id, hoy); await volverRepuestas(x); return; }
  let falta: string | null = null;
  // 2. Visitas: la próxima ya pasó → la siguiente (y se crea su cita); siempre existe la cita de la próxima.
  await tx(async (c) => {
    const s = (await c.query<{ next: string | null; dow: number; nth: number; meses: number[] | null; st: string }>(`select next_visit_on::text as next, dow, nth, visit_months as meses, status as st from plan_subscriptions where id = $1::bigint for update`, [x.id])).rows[0]!;
    if (s.st !== "active" || !s.next) return;
    let next = s.next;
    while (next < hoy) next = siguienteVisita(next, s.dow, s.nth, s.meses);
    if (next !== s.next) await c.query(`update plan_subscriptions set next_visit_on = $2::date, updated_at = now() where id = $1::bigint`, [x.id, next]);
    falta = await visitaSiDeja(c, x.numero, next, entorno) ? null : next;
  });
  // 3. Cobro del período (uno por período: idem = plan + fecha del cobro).
  await sinAtrasos(x.id, hoy);
  await cobrarPeriodo(x.id, hoy);
  // Una página que hoy no recibe nada nuevo (oculta, en borrador) sigue con sus planes: su visita nace cuando su mes ya está cobrado.
  if (falta) await tx((c) => visitaSiDeja(c, x.numero, falta!, entorno));
  await volverRepuestas(x);
}
/* 23 dic (dinero) · La pausa que terminó. Antes solo cambiaba el estado: next_charge_on se quedaba en el mes que venía y el barrido cobraba uno por uno los
   meses parados (un plan de abril y octubre: 9 cobros en 9 vueltas). Ahora el próximo cobro es el primero de su calendario desde hoy. Si ese período ya tiene un
   cobro en camino, no se mueve: lo termina su camino de siempre (cobrarPeriodo › enCamino). Con las dos partes, el aviso a la persona y al negocio cuando el
   plan es de meses fijos o su cobro se movió: anotado en la misma transacción (notice_owed), una vez por pausa. */
async function volverDePausa(x: { id: string; numero: string }, hoy: string): Promise<void> {
  const w0 = (await db().query<{ biz: string; uid: string }>(`select business_id as biz, user_id::text as uid from plan_subscriptions where id = $1::bigint and status = 'paused' and paused_until is not null and paused_until <= $2::date`, [x.id, hoy])).rows[0];
  if (!w0) return;
  let perd: Perdonada[] = [];
  const avisa = (await puedeCobrarNuevo({ negocio: w0.biz, persona: w0.uid })).ok; // si falta una parte, justo después queda en pausa por esa razón (frenarPlan)
  const hecho = await tx(async (c) => {
    const w = (await c.query<{ hasta: string; next: string | null; cobro: string | null; day: number; dow: number; nth: number; meses: number[] | null; op: string; plan: string; plan_en: string; cl: string | null; camino: boolean }>(
      `select s.paused_until::text as hasta, s.next_visit_on::text as next, s.next_charge_on::text as cobro, s.charge_day as day, s.dow, s.nth, s.visit_months as meses, s.operation_id::text as op,
              o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, nullif(u.first_name, '') as cl,
              exists (select 1 from offsession_charges q where q.kind = 'plan' and q.ref_id = s.id::text and q.status = 'pending') or exists (select 1 from plan_months m where m.plan_id = s.id) as camino
         from plan_subscriptions s join operations o on o.id = s.operation_id join users u on u.id = s.user_id
        where s.id = $1::bigint and s.status = 'paused' and s.paused_until is not null and s.paused_until <= $2::date for update of s`, [x.id, hoy])).rows[0];
    if (!w) return false;
    const cobro = w.cobro && !w.camino ? primerCobro(w.cobro, w.day, hoy) : w.cobro;
    let next = w.next ?? hoy;
    while (next < hoy) next = siguienteVisita(next, w.dow, w.nth, w.meses);
    const plan: Bi = { es: w.plan, en: w.plan_en }, llave = `plan_vuelve:${x.id}:${w.hasta}`;
    const debe: AvisosPlan | null = avisa && cobro && (w.meses?.length || cobro !== w.cobro) ? { desde: new Date().toISOString(), avisos: [
      { a: "u", quien: w0.uid, tpl: "plan_vuelve", v: { plan, dia: diaBi(next), cobro: diaBi(cobro) }, href: `/plan/${x.numero}`, ref: ["plan", x.numero], unaVez: llave },
      { a: "b", quien: w0.biz, tpl: "biz_plan_cambio", v: { cliente: w.cl ?? { es: "El cliente", en: "The customer" }, plan, que: { es: "terminó la pausa y su plan sigue; los meses en pausa no se cobran", en: "the pause ended and the plan continues; the paused months are not charged" } }, href: `/panel/${w0.biz}/hoy`, ref: ["plan", x.numero], unaVez: llave }] } : null;
    if (cobro && cobro !== w.cobro) perd = await perdonadas(c, x.id, cobro);
    await c.query(`update plan_subscriptions set status = 'active', paused_until = null, next_charge_on = $2::date, notice_owed = coalesce($3::jsonb, notice_owed), updated_at = now() where id = $1::bigint`, [x.id, cobro, debe ? JSON.stringify(debe) : null]);
    if (cobro !== w.cobro) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'plan_resumed', 'system', $2::jsonb)`, [w.op, JSON.stringify(
      { es: `Terminó la pausa: próximo cobro el ${cobro}. Los meses en pausa no se cobran`, en: `The pause ended: next charge on ${cobro}. The paused months are not charged` })]);
    return !!debe;
  });
  await avisarPerdonadas(perd);
  if (hecho) await avisosPlan(x.id);
}
/* 23 dic (dinero) · Un plan activo con un cobro atrasado: solo se cobra el mes que toca (el que está corriendo) o el que sí tuvo su visita; lo demás estuvo
   parado (la tarjeta que falló y se arregló después, el barrido que no corrió) y no se cobra. Las visitas de un período son las que caen desde su cobro hasta el
   siguiente, como en visitaSinDar y frenarPlan. Un cobro en camino, o un «no» por aplicar, sigue su camino de siempre. */
async function sinAtrasos(subId: string, hoy: string): Promise<void> {
  let perd: Perdonada[] = [];
  await tx(async (c) => {
    const s = (await c.query<{ cobro: string; day: number; op: string; num: string; tz: string; suelto: boolean }>(
      `select s.next_charge_on::text as cobro, s.charge_day as day, s.operation_id::text as op, o.number as num, ci.timezone as tz,
              not exists (select 1 from offsession_charges q where q.kind = 'plan' and q.ref_id = s.id::text and (q.status = 'pending' or q.fail_step = 'owed')) as suelto
         from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id
        where s.id = $1::bigint and s.status = 'active' and s.next_charge_on < $2::date and not exists (select 1 from plan_months m where m.plan_id = s.id) for update of s`, [subId, hoy])).rows[0];
    if (!s?.suelto) return;
    const fin = mesSiguiente(s.cobro, s.day);
    const v = await visitasDe(c, s.num, s.tz, s.cobro, fin);
    if (v.dada || (fin > hoy && !v.quitada)) return;
    const cobro = primerCobro(fin, s.day, hoy);
    perd = await perdonadas(c, subId, cobro);
    await c.query(`update plan_subscriptions set next_charge_on = $2::date, retry_on = null, fail_count = 0, updated_at = now() where id = $1::bigint`, [subId, cobro]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'plan_resumed', 'system', $2::jsonb)`, [s.op, JSON.stringify(
      { es: `Lo que estuvo parado no se cobra (desde el ${s.cobro}): próximo cobro el ${cobro}`, en: `The time it was stopped is not charged (since ${s.cobro}): next charge on ${cobro}` })]);
  });
  await avisarPerdonadas(perd);
}
/* Las visitas del plan entre un cobro y el siguiente: ¿alguna se dio (la que se repuso, no: esa la da su repuesta)? ¿la pausa quitó una que ya pasó? */
async function visitasDe(c: Q, num: string, tz: string, desde: string, fin: string): Promise<{ dada: boolean; quitada: boolean }> {
  return (await c.query<{ dada: boolean; quitada: boolean }>(
    `select coalesce(bool_or(status in ('confirmed', 'done') and scheduled_at <= now() and not (details ? 'repuestaPor')), false) as dada,
            coalesce(bool_or(status = 'cancelled' and cancel_reason = 'plan_pausa' and scheduled_at <= now()), false) as quitada
       from operations where kind = 'appointment' and details->>'plan' = $1 and ${DIA_PLAN("operations", "$4")} >= $2::date and ${DIA_PLAN("operations", "$4")} < $3::date`, [num, desde, fin, tz])).rows[0]!;
}
/* 23 dic (dinero) · Los meses que se perdonan (desde el próximo cobro que tenía, o `desde`, hasta el nuevo) y cuya visita SÍ se dio: una alerta por período para el
   equipo de dinero, anotada en la transacción que mueve el cobro; el aviso sale después del commit (avisarPerdonadas). El mes ya cobrado, o con su cobro ya
   mandado, no cuenta; uno anotado que nunca salió sí (se suelta: el plan ya no lo espera). */
type Perdonada = { detalle: Bi; ciudad: string };
async function perdonadas(c: PoolClient, subId: string, hasta: string, desde?: string, sinCobros = false): Promise<Perdonada[]> {
  const s = (await c.query<{ cobro: string | null; day: number; num: string; biz: string; negocio: string; city: string; cents: number; tz: string; hoy: string; cobrado: boolean }>(
    `select s.next_charge_on::text as cobro, s.charge_day as day, o.number as num, s.business_id as biz, b.name as negocio, s.city_id as city, s.price_cents as cents, ci.timezone as tz, (now() at time zone ci.timezone)::date::text as hoy, s.charges_ok > 0 as cobrado
       from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id join cities ci on ci.id = s.city_id where s.id = $1::bigint`, [subId])).rows[0];
  const L: Perdonada[] = [];
  if (!s || await conMeses(c, subId)) return L; // con registro por mes, el de una visita dada sigue abierto y se cobra: no se perdona ninguno
  const AL = await import("./dinero-alertas"), meses: [string, string][] = [];
  if (!sinCobros) for (let p = desde ?? s.cobro; p && p < hasta && p <= s.hoy; p = mesSiguiente(p, s.day)) meses.push([p, p]);
  // Al cancelar: ningún cobro todavía y su primera visita ya se dio (se movió antes de que ese día fuera el tope; hoy ninguna pantalla la adelanta). Cuenta para el mes de ese primer cobro.
  if (sinCobros && s.cobro && s.cobro > s.hoy && !s.cobrado) meses.push([s.cobro, "2000-01-01"]);
  for (const [p, a] of meses) {
    if (!(await visitasDe(c, s.num, s.tz, a, mesSiguiente(p, s.day))).dada) continue;
    if ((await c.query(`select 1 from offsession_charges where kind = 'plan' and ref_id = $1 and purpose = $2 and (status = 'done' or (status = 'pending' and sent_at is not null)) limit 1`, [subId, `periodo-${p}`])).rowCount) continue;
    const detalle: Bi = { es: `El plan ${s.num} de ${s.negocio} dio su visita del mes que se cobraba el ${p} y ese mes (${money(s.cents)}) no se cobró: el plan estuvo parado, se saltó o se canceló antes de cobrarlo, y eso no se cobra solo. Decide si se arregla con el negocio.`,
      en: `Plan ${s.num} from ${s.negocio} gave its visit for the month due on ${p} and that month (${money(s.cents)}) was not charged: the plan was stopped, skipped or canceled before it was charged, and that is not charged automatically. Decide whether to settle it with the business.` };
    if (await AL.anotarNuevaEnTx(c, "served_unbilled", `plan:${subId}:${p}`, { monto: s.cents, detalle, negocio: s.biz, ciudad: s.city })) L.push({ detalle, ciudad: s.city });
  }
  return L;
}
async function avisarPerdonadas(L: Perdonada[]): Promise<void> {
  if (!L.length) return;
  const AL = await import("./dinero-alertas");
  for (const x of L) await AL.avisarAlEquipo("served_unbilled", x);
}
/* La visita, si la base la deja nacer (operations_partes). false = todavía no: lo demás de la transacción queda. */
async function visitaSiDeja(c: PoolClient, numero: string, fecha: string, entorno: string): Promise<boolean> {
  await c.query("savepoint visita_plan");
  try { await crearVisita(c, numero, fecha, entorno); } catch (e) { if (!parteFuera(e)) throw e; await c.query("rollback to savepoint visita_plan"); return false; }
  await c.query("release savepoint visita_plan");
  return true;
}
/* Decisión DE · El plan que frenarPlan acaba de parar: las visitas que nadie pagó se quitan (desde el próximo cobro) y la que ya estaba pagada se da. */
/* S-46 · Un plan, ahora (id de plan_subscriptions): si ya no puede cobrarse, queda en pausa con su razón, sin sus visitas y con sus avisos, como en el barrido. Para el motor que
   deja de mostrar el servicio o su negocio (se llama después de su commit). Las veces que se llame da lo mismo; true = el plan está parado. */
export async function frenarPlanYa(planId: string): Promise<boolean> {
  const x = (await db().query<{ id: string; numero: string }>(`select s.id::text, o.number as numero from plan_subscriptions s join operations o on o.id = s.operation_id where s.id = $1::bigint and s.status <> 'cancelled'`, [planId])).rows[0];
  const f = x ? await frenarPlan(x.id) : null;
  if (!x || !f || "sigue" in f) return false;
  await planFrenado(x, f.visita, ENTORNO);
  return true;
}
async function planFrenado(x: { id: string; numero: string }, visita: string | null, entorno: string): Promise<void> {
  const AL = await import("./dinero-alertas"), devs: string[] = [];
  const revisa = await tx(async (c) => {
    await candadoCitas(c, x.id);
    const s = (await c.query<{ razon: string; biz: string; ciudad: string; precio: number; cobro: string }>(`select pause_reason as razon, business_id as biz, city_id as ciudad, price_cents as precio, next_charge_on::text as cobro from plan_subscriptions where id = $1::bigint and status = 'paused' and pause_reason is not null for update`, [x.id])).rows[0];
    if (!s) return null;
    const pagadas = await repuestasPagadas(c, x.numero);
    const q = await c.query<{ pagada: boolean; num: string; dia: string; pago: string | null }>(`update operations v set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'plan_pausa' from plan_subscriptions s join cities ci on ci.id = s.city_id
                    where s.id = $1::bigint and v.kind = 'appointment' and v.details->>'plan' = $2 and v.status = 'confirmed' and coalesce(v.status_detail, '') = '' and v.scheduled_at > now() and (s.pause_reason = 'servicio' or v.number <> all($3::text[]))
                      and (s.pause_reason = 'servicio' or not ${PAGADA}) and not ${EN_REVISION}
                  returning v.number as num, (v.scheduled_at at time zone ci.timezone)::date::text as dia, (select m.payment_id::text from plan_months m where m.plan_id = s.id and m.month = plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) and m.payment_id is not null) as pago, (v.number = any($3::text[]) or (not (v.details ? 'repone') and ${PAGADA})) as pagada`, [x.id, x.numero, pagadas]);
    await soltarRepuestas(c, x.numero, s.razon !== "servicio");
    if (visita) await visitaSiDeja(c, x.numero, visita, entorno);
    await pararSinMarcar(c, x.id); // que pasara su hora no basta para cobrar ese mes (plan-parada)
    // KG + JP · Con registro por mes: la que se quitó sin pagar se le dice a los dos; la pagada de un servicio que ya no está vuelve entera, anotada aquí mismo.
    if (await mesesAlDia(c, x, entorno)) {
      await avisaQuitadas(c, x.id, s.razon === "servicio" ? [] : q.rows.filter((v) => !v.pagada));
      const L = q.rows.filter((v) => v.pagada), dev: string[] = [];
      for (const v of L) { const d = v.pago ? await devolverMes(c, x, v.pago, `Plan ${x.numero}: el servicio ya no está y su visita pagada no se da`) : null; if (d) dev.push(d); }
      devs.push(...dev);
      if (dev.length === L.length) return null;
    }
    // S-46 · Una visita ya pagada que no se da: lo cobrado queda como está y decide el equipo.
    if (s.razon !== "servicio" || !q.rows.some((v) => v.pagada)) return null;
    const al = { monto: s.precio, negocio: s.biz, ciudad: s.ciudad, detalle: {
      es: `El plan ${x.numero} quedó en pausa porque su servicio no está disponible y tenía una visita ya pagada (${money(s.precio)}) que no se va a dar. No se devolvió nada: decide si se devuelve.`,
      en: `Plan ${x.numero} was paused because its service is not available and it had a visit already paid (${money(s.precio)}) that will not happen. Nothing was refunded: decide whether to refund it.` } };
    return (await AL.anotarNuevaEnTx(c, "refund_stuck", `plan-visita:${x.id}:${s.cobro}`, al)) ? al : null;
  });
  if (revisa) await AL.avisarAlEquipo("refund_stuck", { detalle: revisa.detalle, ciudad: revisa.ciudad });
  for (const d of devs) await mandarDevolucion(d, x);
  await avisosPlan(x.id); // S-46 · lo que quedó debido al parar (frenarPlan)
}
/* KG + JP · La devolución entera del cobro de un mes cuya visita ya no está: se anota en la transacción de quien llama (una por pago, su llave); null si no se pudo (una disputa, otra en camino):
   decide el equipo. mandarDevolucion, después del commit; si no contesta, la termina el barrido. */
export async function devolverMes(c: PoolClient, x: { id: string; numero: string }, pago: string, motivo: string): Promise<string | null> {
  return (await import("./cobros")).devolverPagoEntero(c, { sistema: "planes" }, { paymentId: pago, motivo, idem: llaveVisita({ sub: x.id, pid: pago }), nadieMira: true, sinVisita: true });
}
export async function mandarDevolucion(dev: string, x: { id: string; numero: string }, avisa = true): Promise<void> {
  await (await import("./cobros")).ejecutarDevolucionPago(dev, { nadieMira: true }).catch((e) => console.error(`[planes] la devolución de un mes del plan ${x.numero}: la retoma el barrido`, e));
  if (!avisa) return;
  const p = (await db().query<{ uid: string; plan: string; plan_en: string; monto: number }>(`select o.user_id::text as uid, o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, r.amount_cents as monto
      from operations o, refunds r where o.number = $1 and o.kind = 'plan' and r.id = $2::bigint and r.status in ('pending', 'done')`, [x.numero, dev])).rows[0];
  if (p) await (await import("./avisos")).avisar(p.uid, "plan_cobro_vuelve", { plan: { es: p.plan, en: p.plan_en }, monto: money(p.monto) }, { href: `/plan/${x.numero}`, ref: ["plan", x.numero], unaVez: `plan_cobro_vuelve:${dev}` });
}
/* KG + JP · Las visitas sin pagar que se quitaron porque una de las partes ya no está: a los dos, anotado con lo demás que el plan debe (avisosPlan lo manda después del commit). */
async function avisaQuitadas(c: PoolClient, subId: string, L: { num: string; dia: string }[]): Promise<void> {
  if (!L.length) return;
  const n = (await c.query<{ num: string; uid: string; biz: string; negocio: string; plan: string; plan_en: string; cl: string | null }>(`select o.number as num, s.user_id::text as uid, s.business_id as biz, b.name as negocio, o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, nullif(u.first_name, '') as cl
      from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id join users u on u.id = s.user_id where s.id = $1::bigint`, [subId])).rows[0]!;
  const plan: Bi = { es: n.plan, en: n.plan_en }, ref: [string, string] = ["plan", n.num];
  const avisos = L.flatMap((v): AvisosPlan["avisos"] => [
    { a: "u", quien: n.uid, tpl: "plan_visita_quitada", v: { plan, negocio: n.negocio, dia: diaBi(v.dia) }, href: `/plan/${n.num}`, ref, unaVez: `plan_visita_quitada:${v.num}` },
    { a: "b", quien: n.biz, tpl: "biz_plan_visita_quitada", v: { cliente: n.cl ?? { es: "un cliente", en: "a customer" }, plan, dia: diaBi(v.dia) }, href: `/panel/${n.biz}/hoy`, ref, unaVez: `plan_visita_quitada:${v.num}` }]);
  await sumaAvisos(c, subId, avisos);
}
const sumaAvisos = (c: PoolClient, subId: string, avisos: AvisosPlan["avisos"]) => c.query(`update plan_subscriptions set notice_owed = case when notice_owed is null then $2::jsonb else jsonb_set(notice_owed, '{avisos}', coalesce(notice_owed->'avisos', '[]'::jsonb) || ($2::jsonb->'avisos')) end where id = $1::bigint`,
    [subId, JSON.stringify({ desde: new Date().toISOString(), avisos } satisfies AvisosPlan)]);
/* Un aviso a cada parte sobre una visita del plan que el sistema repuso o cerró, anotado con lo demás que el plan debe. */
async function debeAvisos(c: PoolClient, subId: string, cita: string, tplU: string, tplB: string, dia: string, sigue: Bi, nueva: string | null): Promise<void> {
  const n = (await c.query<{ num: string; uid: string; biz: string; negocio: string; plan: string; plan_en: string; cl: string | null }>(`select o.number as num, s.user_id::text as uid, s.business_id as biz, b.name as negocio, o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, nullif(u.first_name, '') as cl
      from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id join users u on u.id = s.user_id where s.id = $1::bigint`, [subId])).rows[0]!, plan: Bi = { es: n.plan, en: n.plan_en }, ref: [string, string] = ["appointment", cita];
  await sumaAvisos(c, subId, [{ a: "u", quien: n.uid, tpl: tplU, v: { negocio: n.negocio, dia: diaBi(dia), plan, sigue, ...(nueva ? { nueva: diaLargo(nueva) } : {}) }, href: `/cita/${cita}`, ref, unaVez: `${tplU}:${cita}` },
    { a: "b", quien: n.biz, tpl: tplB, v: { cliente: n.cl ?? { es: "un cliente", en: "a customer" }, plan, dia: diaBi(dia), que: sigue, sigue }, href: `/panel/${n.biz}/hoy?det=cita:${cita}`, ref, unaVez: `${tplB}:${cita}` }]);
}
/* El negocio volvió: el plan sigue como «Reanudar» (la próxima visita después de hoy y su cobro ese día; lo que estuvo parado no se cobra) y al cliente le llega
   plan_sigue. S-46 · También el que esperaba a su servicio. Una vez (where pause_reason; la base la borra al salir de la pausa). */
async function seguirPlanDelNegocio(x: { id: string; numero: string }, hoy: string): Promise<void> {
  let perd: Perdonada[] = [];
  const hecho = await tx(async (c) => {
    await candadoCitas(c, x.id);
    const w = (await c.query<{ dow: number; nth: number; meses: number[] | null; desde: string; uid: string; op: string; plan: string; plan_en: string; negocio: string }>(
      `select s.dow, s.nth, s.visit_months as meses, extract(epoch from s.updated_at)::bigint::text as desde, s.user_id::text as uid, s.operation_id::text as op,
              o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, b.name as negocio
         from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id where s.id = $1::bigint and s.status = 'paused' and s.pause_reason in ('negocio', 'servicio') for update of s`, [x.id])).rows[0];
    if (!w) return false;
    await pararSinMarcar(c, x.id);
    await mesesAlDia(c, x, ENTORNO); // otra vez al volver, antes de que toque ningún cobro: también la del plan que se paró sin pasar por planFrenado
    const next = siguienteVisita(hoy, w.dow, w.nth, w.meses);
    const debe: AvisosPlan = { desde: new Date().toISOString(), avisos: [{ a: "u", quien: w.uid, tpl: "plan_sigue", v: { plan: { es: w.plan, en: w.plan_en }, negocio: w.negocio, dia: diaBi(next) },
      href: `/plan/${x.numero}`, ref: ["plan", x.numero], unaVez: `plan_sigue:${x.id}:n${w.desde}` }] };
    perd = await perdonadas(c, x.id, next);
    await c.query(`update plan_subscriptions set status = 'active', next_visit_on = $2::date, next_charge_on = greatest(coalesce(next_charge_on, $2::date), $2::date), retry_on = null, fail_count = 0, notice_owed = $3::jsonb, updated_at = now() where id = $1::bigint`,
      [x.id, next, JSON.stringify(debe)]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'plan_resumed', 'system', $2::jsonb)`, [w.op, JSON.stringify(
      { es: `El plan sigue: próxima visita el ${next}. Lo que estuvo parado no se cobra`, en: `The plan continues: next visit on ${next}. The time it was stopped is not charged` })]);
    return true;
  });
  await avisarPerdonadas(perd);
  if (hecho) await avisosPlan(x.id);
}

/* 21 nov (9t4) · El cobro del período, como el de Pro (lib/cobro-fuera.ts): (1) la INTENCIÓN se anota (offsession_charges 'pending': la llave, el monto,
   la comisión, la tarjeta y el período fijos); (2) la pasarela con ESA llave; (3) el cierre (el período avanza, el pago y su evento) en otra transacción,
   una vez. Antes, la llave era el número de intento (cobros + rechazos) y un «sin respuesta» contaba como rechazo: el siguiente intento iba con OTRA llave
   y podía cobrar dos veces el mismo período. Ahora un «sin respuesta» deja la intención en camino (el plan no cambia: ni fallo, ni reintento, ni aviso)
   y la terminan el siguiente barrido del plan o el de los cobros (barrerCobrosFuera) con la MISMA llave; pasadas 23 h, la alerta y ningún cobro más.
   Un «no» del banco sí cuenta: reintento a los 2 y 4 días (otra intención, otra llave); al tercero, el plan queda en pausa. Nunca dos cobros del mismo
   período (la base: un solo 'done' por plan y período). */
async function cobrarPeriodo(subId: string, hoy: string): Promise<void> {
  const CF = await import("./cobro-fuera");
  // Una intención en camino de este plan (de cualquier período) se termina primero: nadie le cobra otra cosa mientras tanto.
  const camino = await CF.enCamino("plan", subId);
  if (camino) { await terminarCobroPlan(camino); return; }
  // 29 nov (LAUNCH 9q «La misma clase del corte (1) en el plan del Hogar», 0249) · El «no» de una intención anterior que su flujo no llegó a aplicar (el
  // proceso se cortó entre rechazarla y contar el fallo): se aplica ANTES de anotar otra (falloPlan, una vez). Antes el plan seguía activo sin el fallo ni
  // el reintento y aquí se anotaba OTRA intención para el mismo mes, que se cobraba en el acto sin contar el fallo ni avisar.
  const debidos = await CF.fallosDebidos("plan", subId);
  if (debidos.length) { for (const id of debidos) await falloPlan(id); return; }
  const s = (await db().query<{ op: string; num: string; biz: string; uid: string; city: string; cents: number; pm: string; next: string; day: number }>(
    `select s.operation_id::text as op, o.number as num, s.business_id as biz, s.user_id::text as uid, s.city_id as city, s.price_cents as cents, s.payment_method as pm, s.next_charge_on::text as next,
            s.charge_day as day
       from plan_subscriptions s join operations o on o.id = s.operation_id where s.id = $1::bigint and s.status = 'active' and s.next_charge_on <= $2::date and (s.retry_on is null or s.retry_on <= $2::date)`, [subId, hoy])).rows[0];
  if (!s) return;
  const pn = await puedeCobrarNuevo({ negocio: s.biz, persona: s.uid }); // Decisión DE · un mes más del plan
  if (!pn.ok) { const f = await frenarPlan(subId); if (f && !("sigue" in f)) await planFrenado({ id: subId, numero: s.num }, f.visita, ENTORNO); return; }
  const destino = await cuentaDe(db(), s.biz);
  // Sin cuenta de cobro del negocio no se anota nada (no hay a quién cobrarle). 29 nov (LAUNCH 9q, 0249; DECISIÓN TOMADA en REVISION) · Ya no cuenta como un
  // «no» del banco del cliente: el plan espera la cuenta del negocio, sin visitas ni cobros (esperaCuenta).
  if (!destino) { await esperaCuenta(subId, s); return; }
  const fee = Math.min(await comision(db(), "plan", s.cents), s.cents);
  // S-46 · La última mirada y la intención, juntas: con el plan tomado, en la misma transacción.
  let para: string | null | undefined;
  const a = await tx(async (c) => {
    if (!(await c.query(`select 1 from plan_subscriptions where id = $1::bigint and status = 'active' and next_charge_on = $2::date and (retry_on is null or retry_on <= $3::date) for update`, [subId, s.next, hoy])).rowCount) return null;
    // Otra vuelta pudo cobrarlo y recibir un «no» desde que se leyó: si falta aplicarlo, va primero; si ya se aplicó, su reintento es otro día.
    if (await CF.sinTerminar(c, "plan", subId)) return null;
    const f = await frenarPlan(subId, c);
    if (f) { if (!("sigue" in f)) para = f.visita; return null; }
    return CF.anotarCobro({ kind: "plan", ref: subId, para: `periodo-${s.next}`, op: s.op, negocio: s.biz, ciudad: s.city, payer: s.uid, monto: s.cents, fee, destino, pm: s.pm,
    idem: (k) => `plan-${subId}-${s.next}-i${k}`, detalle: { meta: { plan: s.num, business_id: s.biz }, next: s.next, day: s.day } }, c);
  });
  if (!a) {
    if (para !== undefined) await planFrenado({ id: subId, numero: s.num }, para, ENTORNO);
    return;
  }
  await terminarCobroPlan(a);
}
/* KG + JP · El cobro del mes que toca, en un plan con registro por mes: el día de su visita (plan_dia_de_cobro), uno por mes (`periodo-AAAA-MM-01`). También en pausa de un mes o cancelado, si la
   visita de ese mes se dio: el negocio trabajó. Los mismos pasos de cobrarPeriodo; lo que se cobra se decide con el plan tomado, sus meses recién leídos y dentro del candado de los cobros. */
async function cobrarMes(subId: string, hoy: string): Promise<void> {
  const CF = await import("./cobro-fuera");
  const camino = await CF.enCamino("plan", subId);
  if (camino) { await terminarCobroPlan(camino); return; }
  const debidos = await CF.fallosDebidos("plan", subId);
  if (debidos.length) { for (const id of debidos) await falloPlan(id); return; }
  const s = (await db().query<{ op: string; num: string; biz: string; uid: string; city: string; cents: number; pm: string; next: string; day: number; st: string }>(
    `select s.operation_id::text as op, o.number as num, s.business_id as biz, s.user_id::text as uid, s.city_id as city, s.price_cents as cents, s.payment_method as pm, s.next_charge_on::text as next, s.charge_day as day, s.status as st
       from plan_subscriptions s join operations o on o.id = s.operation_id
      where s.id = $1::bigint and s.next_charge_on <= $2::date and (s.retry_on is null or s.retry_on <= $2::date) and s.fail_count < 3 and (s.status in ('active', 'cancelled') or (s.status = 'paused' and s.paused_until is not null))`, [subId, hoy])).rows[0];
  if (!s || pasarela.modo() === "apagado") return;
  const pn = await puedeCobrarNuevo({ negocio: s.biz, persona: s.uid });
  const destino = pn.ok ? await cuentaDe(db(), s.biz) : null;
  if (s.st === "active" && !pn.ok) { const f = await frenarPlan(subId); if (f && !("sigue" in f)) await planFrenado({ id: subId, numero: s.num }, f.visita, ENTORNO); return; }
  if (s.st === "active" && !destino) { await esperaCuenta(subId, s); return; }
  if (!destino) { if (s.st === "cancelled") await sinCobrar(subId); return; } // en pausa de un mes: se mira otra vez al volver
  const fee = Math.min(await comision(db(), "plan", s.cents), s.cents);
  let para: string | null | undefined;
  const a = await tx(async (c) => {
    await candadoCitas(c, subId);
    if (!(await c.query(`select 1 from plan_subscriptions where id = $1::bigint and status = $2 and next_charge_on = $3::date and (retry_on is null or retry_on <= $4::date) and fail_count < 3 for update`, [subId, s.st, s.next, hoy])).rowCount) return null;
    // Como en cobrarPeriodo: un «no» de otra vuelta va primero, o su reintento es otro día.
    if (await CF.sinTerminar(c, "plan", subId)) return null;
    const f = await frenarPlan(subId, c);
    if (f) { if (!("sigue" in f)) para = f.visita; return null; }
    const d = await diaDeCobro(c, subId);
    if (!d || d.dia > hoy) { await recalcular(c, subId); return null; }
    const ya = await mesLibre(c, subId, d.mes);
    if (ya) { if (ya === "done") await mesARevision(c, subId, d.mes, "cobro_sin_aplicar"); return null; } // ese mes ya tuvo un cobro: nunca otro; decide el equipo
    return CF.anotarCobro({ kind: "plan", ref: subId, para: `periodo-${d.mes}`, op: s.op, negocio: s.biz, ciudad: s.city, payer: s.uid, monto: s.cents, fee, destino, pm: s.pm,
      idem: (k) => `plan-${subId}-${d.mes}-i${k}`, detalle: { meta: { plan: s.num, business_id: s.biz }, next: d.mes, day: s.day } }, c);
  });
  if (!a) {
    if (para !== undefined) await planFrenado({ id: subId, numero: s.num }, para, ENTORNO);
    return;
  }
  await terminarCobroPlan(a);
}
/* KG + JP · Un plan cancelado con el mes de una visita dada que ya no se puede cobrar (una de las partes se fue, el negocio no tiene cuenta, el banco dijo que no tres veces): a revisión, con la
   alerta del equipo de dinero (served_unbilled), una vez por mes. En la transacción de quien llama; devuelve el aviso al equipo, para después del commit. */
async function mesSinCobrar(c: PoolClient, subId: string): Promise<Perdonada | null> {
  const d = await diaDeCobro(c, subId);
  if (!d || !(await mesARevision(c, subId, d.mes, "sin_cobrar"))) return null;
  const s = (await c.query<{ num: string; biz: string; negocio: string; city: string; cents: number }>(`select o.number as num, s.business_id as biz, b.name as negocio, s.city_id as city, s.price_cents as cents
      from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id where s.id = $1::bigint`, [subId])).rows[0]!;
  const detalle: Bi = { es: `El plan ${s.num} de ${s.negocio} se canceló con la visita de ${d.mes.slice(0, 7)} ya dada y ese mes (${money(s.cents)}) no se pudo cobrar. No se cobra solo: decide si se arregla con el negocio.`,
    en: `Plan ${s.num} from ${s.negocio} was canceled with its ${d.mes.slice(0, 7)} visit already given and that month (${money(s.cents)}) could not be charged. It is not charged automatically: decide whether to settle it with the business.` };
  return (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "served_unbilled", `plan:${subId}:${d.mes}`, { monto: s.cents, detalle, negocio: s.biz, ciudad: s.city })) ? { detalle, ciudad: s.city } : null;
}
async function dadaSinCobrar(c: PoolClient, subId: string, mes: string): Promise<Perdonada | null> {
  const s = (await c.query<{ num: string; biz: string; negocio: string; city: string; cents: number }>(`select o.number as num, s.business_id as biz, b.name as negocio, s.city_id as city, s.price_cents as cents
      from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id where s.id = $1::bigint`, [subId])).rows[0]!;
  const detalle: Bi = { es: `La visita de ${mes.slice(0, 7)} del plan ${s.num} de ${s.negocio} ya se dio y su cobro (${money(s.cents)}) no pasó en tres intentos. El plan está en pausa y ese mes se cobra cuando la persona cambie la tarjeta: si no la cambia, decide si se arregla con el negocio.`,
    en: `The ${mes.slice(0, 7)} visit of plan ${s.num} from ${s.negocio} was already given and its charge (${money(s.cents)}) did not go through in three attempts. The plan is paused and that month is charged when the customer changes the card: if they do not, decide whether to settle it with the business.` };
  return (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "served_unbilled", `plan:${subId}:${mes}`, { monto: s.cents, detalle, negocio: s.biz, ciudad: s.city })) ? { detalle, ciudad: s.city } : null;
}
async function sinCobrar(subId: string): Promise<void> {
  const x = await tx(async (c) => {
    await candadoCitas(c, subId);
    return (await c.query(`select 1 from plan_subscriptions where id = $1::bigint and status = 'cancelled' for update`, [subId])).rowCount ? mesSinCobrar(c, subId) : null;
  });
  if (x) await avisarPerdonadas([x]);
}
/* KG + JP · El cierre del cobro de un mes, en la transacción que lo marca hecho: el pago al libro y su mes (plan-meses › cerrarMesCobrado), juntos. Si su visita ya no está, la devolución entera
   queda anotada aquí mismo; cualquier otra cosa deja su alerta (offsession_unapplied) también aquí. */
type CierreMes = { aplicado: boolean; dev: string | null; alerta: Bi | null };
async function cierreDelMes(c: PoolClient, a: import("./cobro-fuera").Intencion, x: { id: string; numero: string }, h: { pi: string; marca: string | null; l4: string | null }): Promise<CierreMes> {
  const ym = a.para.slice(8, 15);
  await mesesAlDia(c, x, ENTORNO); // toma las citas del negocio y el plan, en ese orden
  const mes = await mesDelCobro(c, a.ref, ym);
  await pagoDelPlan(c, a, h.pi, h.marca, h.l4, !!mes?.cobra);
  const pago = (await c.query<{ id: string }>(`select id::text from payments where stripe_payment_intent = $1 and operation_id = $2::bigint and kind = 'plan'`, [h.pi, a.op])).rows[0]?.id;
  const r = pago ? await cerrarMesCobrado(c, a.ref, ym, pago) : "suelto";
  if (r === "pagado") return { aplicado: true, dev: null, alerta: null };
  const dev = r === "devolver" ? await devolverMes(c, x, pago!, `Plan ${x.numero}: el cobro de ${ym} llegó cuando su visita ya no estaba`) : null;
  if (r === "devolver") await mesesAlDia(c, x, ENTORNO); // el mes quedó cerrado: el plan sigue en el siguiente
  if (dev) return { aplicado: false, dev, alerta: null };
  const detalle: Bi = { es: `Se cobró el mes ${ym} del plan ${x.numero} (${money(a.monto)}) cuando ya no aplicaba: ese mes está ${mes ? "cerrado o en revisión" : "sin registro"}. No se aplicó. Decide si se devuelve.`,
    en: `Month ${ym} of plan ${x.numero} was charged (${money(a.monto)}) when it no longer applied: that month is ${mes ? "closed or in review" : "not on record"}. It was not applied. Decide whether to refund it.` };
  return { aplicado: false, dev: null, alerta: (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "offsession_unapplied", a.idem, { monto: a.monto, detalle, negocio: a.negocio, ciudad: a.ciudad })) ? detalle : null };
}
/* Pasos 2 y 3 (también desde barrerCobrosFuera). true = el cobro quedó hecho. */
export async function terminarCobroPlan(a: import("./cobro-fuera").Intencion): Promise<boolean> {
  const CF = await import("./cobro-fuera");
  const d = a.detalle as { next: string; day: number };
  const p0 = (await db().query<{ num: string; uid: string; plan: string; plan_en: string; st: string; next: string | null; city: string }>(
    `select o.number as num, s.user_id::text as uid, o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, s.status as st, s.next_charge_on::text as next, s.city_id as city from plan_subscriptions s join operations o on o.id = s.operation_id where s.id = $1::bigint`, [a.ref])).rows[0];
  if (!p0) return false;
  // KG + JP · Con registro por mes, lo que el plan espera lo dice la fila del mes de este cobro: abierta y con su visita en pie, dada o contada, aunque el plan esté en pausa o cancelado.
  const fila = (await conMeses(db(), a.ref)) ? { mes: await mesDelCobro(db(), a.ref, a.para.slice(8, 15)) } : null;
  if (fila) { const si = a.enviada ? fila.mes?.cobra : fila.mes?.sale; p0.next = si ? d.next : null; if (si) p0.st = "active"; }
  const p = { ...p0, plan: { es: p0.plan, en: p0.plan_en } as Bi };
  // Decisión DE · Un cobro que nunca se mandó no sale si una de las partes ya se fue: se suelta. El que ya salió se termina con su llave.
  const espera = p.st === "active" && p.next === d.next && (a.enviada || (await puedeCobrarNuevo({ negocio: a.negocio, persona: a.payer })).ok);
  // S-46 · Y el que nunca se mandó tampoco sale si el plan ya espera a su servicio.
  const sale = espera && (a.enviada || !!fila?.mes?.dada || !(await db().query(`select 1 where ${PLAN_SIN_SERVICIO("$1::bigint")}`, [a.ref])).rowCount);
  // 23 dic (dinero) · Ni el de un mes que ya pasó entero sin su visita: se suelta y sinAtrasos mueve el cobro en la siguiente vuelta.
  // (El mes solo se mira si el cobro todavía sale: el de un plan cancelado se cierra sin calcularlo.)
  const fin = sale ? mesSiguiente(d.next, d.day) : "9999-12-31", paso = sale && !a.enviada && fin <= await hoyDe(db(), p.city) && !(await visitasDe(db(), p.num, (await db().query<{ tz: string }>(`select timezone as tz from cities where id = $1`, [p.city])).rows[0]!.tz, d.next, fin)).dada;
  let aplicado = false, tarde: Tarde | null = null, perd: Perdonada[] = [], delMes: CierreMes | null = null;
  const cierre = async (c: PoolClient, h: { pi: string; marca: string | null; l4: string | null }) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "planes" }); // Seguridad · S-02 (0471)
    if (fila) { delMes = await cierreDelMes(c, a, { id: a.ref, numero: p.num }, h); aplicado = delMes.aplicado; return; }
    const sigue = primerCobro(mesSiguiente(d.next, d.day), d.day, await hoyDe(c, p.city)); // 23 dic · uno por barrido: los meses que ya pasaron no se cobran
    const u = await c.query(`update plan_subscriptions set charges_ok = charges_ok + 1, next_charge_on = $2::date, fail_count = 0, retry_on = null, updated_at = now() where id = $1::bigint and next_charge_on = $3::date and status = 'active'`,
      [a.ref, sigue, d.next]);
    aplicado = !!u.rowCount;
    if (aplicado) perd = await perdonadas(c, a.ref, sigue, mesSiguiente(d.next, d.day));
    tarde = await pagoDelPlan(c, a, h.pi, h.marca, h.l4, aplicado);
  };
  // 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · Si el banco pide autenticar el cobro del mes, la verificación queda a nombre de
  // quien paga (kind 'plan' con la operación del plan; VERIFICAR_FUERA_MIN: nadie está delante) y le llega plan_verify con el enlace a la hoja, una vez por
  // verificación (esperaPlan); el cobro sigue en camino mientras tanto (el plan no cambia: ni fallo ni reintento). Antes contaba como un «no» del banco. El
  // siguiente barrido, la hoja, el webhook y el vencimiento leen ESA verificación (verifCobro) y lo que dice Stripe (cobroDelBanco) antes de volver a la
  // pasarela: confirmada, el mes se cierra por el MISMO cierre; si no la confirma (rechazada o vencida, su intento ya cancelado en Stripe), cuenta como un
  // cobro que no pasó (reintento a los 2 y 4 días; al tercero, pausa), una vez (quien rechaza la intención), con el aviso que dice eso (plan_sin_verificar).
  // 29 nov (LAUNCH 9q, revisión de 0243 (1)) · Mientras espera, a Stripe se le pregunta una vez cada MIRAR_BANCO_MIN (espaciar: cobro-fuera › cobroDelBanco), no en
  // cada vuelta de cada barrido ni en cada vista del plan o del panel; la hoja y el webhook la pasan a verificada antes de llegar aquí (se mira siempre).
  const VC = await CF.verifCobro(a.idem);
  let r: import("./cobro-fuera").Cobrado;
  if (VC) {
    const q = await CF.cobroDelBanco(VC, { que: { es: `Cobro del plan ${p.num} que el cliente no confirmó con su banco`, en: `Plan ${p.num} charge the customer did not confirm with their bank` }, monto: a.monto, persona: a.payer, negocio: a.negocio, ciudad: a.ciudad,
      cerrada: { es: "Cerrada sola: el cliente confirmó el cobro del plan con su banco en ese momento; el plan siguió con ese cobro.", en: "Closed by itself: the customer confirmed the plan charge with their bank at that moment; the plan continued with that charge." } }, !espera, true);
    if (q.e === "espera") { await esperaPlan(a, p, VC); return false; }
    if (q.e === "calla") return false;
    await CF.cerrarVerif(VC.pi, q.e === "hecho");
    if (q.e === "no") {
      // 29 nov (0249) · El rechazo deja lo que se debe (fail_step) en su misma sentencia y falloPlan lo aplica una vez (o lo salta si el plan ya no lo espera).
      await CF.rechazarSinCobro(a.id, "plan_sin_verificar");
      await falloPlan(a.id);
      return false;
    }
    r = await CF.cerrarConfirmado(a, q, cierre);
  } else {
    // El plan se canceló, se pausó o su período se movió mientras el cobro iba en camino: si nunca se mandó, se suelta; si se mandó y Stripe cobró, el pago
    // queda en el libro y el equipo de dinero decide si se devuelve (offsession_unapplied). Nunca se aplica a otro período.
    // KG + JP · El de un mes con fila que ya salió se termina siempre por su cierre: ahí se decide si paga el mes o vuelve entero.
    if (fila) { if (!sale && !a.enviada && (await CF.soltarSinMandar(a.id, "plan_cambio"))) return true; }
    else if (!sale || paso) {
      return CF.noAplica(a, paso && sale ? "mes_pasado" : "plan_cambio", { es: `el plan ${p.num} ya no esperaba ese cobro (${p.st}, próximo cobro ${p.next ?? "ninguno"}).`, en: `plan ${p.num} no longer expected that charge (${p.st}, next charge ${p.next ?? "none"}).` },
        async (c, h) => { tarde = await pagoDelPlan(c, a, h.pi, null, null, false); }, () => !!tarde).then(async (ok) => { await mandarTarde(tarde, p.num); return ok; });
    }
    r = await CF.terminarCobro(a, cierre, { verif: { usuario: { id: a.payer, negocio: a.negocio, ciudad: a.ciudad }, op: a.op!, base: `${a.idem}-cobro`, kind: "plan", que: "plan", minutos: CF.VERIFICAR_FUERA_MIN } });
    if (!r.ok && !r.enCamino && r.verificar) { await esperaPlan(a, p, r.verificar); return false; }
  }
  if (r.ok) {
    // 9t5 · «Ya cobrado»: si el plan TODAVÍA espera ese mismo período, se pone al día (ver periodoYaPagado); nunca se cobra otra vez.
    if (r.ya) { await periodoYaPagado(a); return true; }
    const m = delMes as CierreMes | null;
    // El mes se cobró: su alerta de «servicio sin cobrar», si la tenía, se cierra sola.
    if (m?.aplicado) await (await import("./dinero-alertas")).cerrarAlertaSola("served_unbilled", `plan:${a.ref}:${a.para.slice(8, 15)}-01`, { es: "El mes ya se cobró", en: "The month was charged" }).catch((e) => console.error(`[planes] la alerta del mes cobrado ${a.para} quedó abierta`, e));
    if (m?.dev) await mandarDevolucion(m.dev, { id: a.ref, numero: p.num });
    if (m?.alerta) await (await import("./dinero-alertas")).avisarAlEquipo("offsession_unapplied", { detalle: m.alerta, ciudad: a.ciudad });
    await avisarPerdonadas(perd);
    // KG + JP, pieza 6 · El recibo de un plan de cada mes dice cuándo se cobra y el próximo cobro (leído ya con este mes cerrado). Meses fijos y los vendidos antes, el de siempre.
    if (aplicado) {
      const x = await cobroDePlan(p.num), mensual = !!x && x.conFilas && !x.fijos, sigue = mensual ? lineaCobro(x) : null;
      await (await import("./avisos")).avisar(p.uid, mensual ? "plan_recibo" : "plan_cobro", { plan: p.plan, monto: money(a.monto), ...(sigue ? { sigue } : {}) }, { href: `/plan/${p.num}`, ref: ["plan", p.num] });
    }
    // El mes quedó cobrado: si la pausa había quitado una visita de repuesto, vuelve ahora (el cobro pudo cerrarse desde la hoja del banco o el webhook). Si falla, la pone la vuelta del plan.
    if (aplicado) await volverRepuestas({ id: a.ref, numero: p.num }).catch(repuestaTarde);
    else if (tarde) await mandarTarde(tarde, p.num);
    else if (!m) await CF.alertaSinAplicar(a, { es: `el plan ${p.num} cambió en ese momento.`, en: `plan ${p.num} changed at that moment.` });
    return true;
  }
  if (r.enCamino) return false;
  await falloPlan(a.id);
  return false;
}
/* 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · El cobro del mes que el banco pide autenticar: el aviso plan_verify con el enlace a la
   hoja sale UNA vez por verificación (su evento verify_requested en la operación del plan, con el candado por intento: cobro-fuera › verificacionNueva); si
   el primero se cortó antes de avisar, el siguiente barrido lo manda (el candado y el evento lo dejan en uno).
   29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2)) · El aviso va dentro de verificacionNueva, antes del evento y con su llave (unaVez):
   si el proceso se corta en medio, el barrido de los cobros lo ve sin evento y lo vuelve a pedir en la siguiente vuelta, y la llave no lo deja salir dos veces. */
async function esperaPlan(a: import("./cobro-fuera").Intencion, p: { num: string; uid: string; plan: Bi }, v: { pi: string; vence: string }): Promise<void> {
  const CF = await import("./cobro-fuera");
  await CF.verificacionNueva(a.op!, v.pi, { es: `El banco pidió que el cliente confirme el cobro del plan de ${money(a.monto)}: se le mandó el aviso con el enlace`, en: `The bank asked the customer to confirm the ${money(a.monto)} plan charge: the notice with the link was sent` },
    async () => (await import("./avisos")).avisar(p.uid, "plan_verify", { plan: p.plan, monto: money(a.monto), horas: CF.horasDe(v.vence) }, { href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`, ref: ["plan", p.num], unaVez: `plan_verify:${v.pi}` }));
}
/* 29 nov (LAUNCH 9q) · Después de la verificación del cobro del mes (confirmada, rechazada o vencida; desde la hoja, el webhook o el barrido): el plan sigue
   por su mismo cierre (terminarCobroPlan), que lee la verificación y no la repite. Quien llega segundo encuentra la intención ya cerrada. Si su intención ya
   no espera y la verificación sigue pendiente (no pasa: el cierre la anota antes), se cierra sola mirando a Stripe (cobro-fuera › verificacionHuerfana). */
export async function trasVerificacionPlan(pi: string): Promise<void> {
  const v = (await db().query<{ base: string; st: string }>(`select base_idem as base, status as st from payment_actions where pi = $1::text and kind = 'plan'`, [pi])).rows[0];
  if (!v || !v.base.endsWith("-cobro")) return;
  const idem = v.base.slice(0, -"-cobro".length), CF = await import("./cobro-fuera");
  const id = (await db().query<{ id: string }>(`select id::text from offsession_charges where kind = 'plan' and idem_key = $1 and status = 'pending'`, [idem])).rows[0]?.id;
  const a = id ? await CF.intencion(id) : null;
  if (a?.st === "pending") await terminarCobroPlan(a);
  else if (v.st === "pendiente") await CF.verificacionHuerfana(pi, idem, (b) => ({ que: { es: `Cobro del plan (${b.idem}) que el cliente confirmó cuando ya no se esperaba`, en: `Plan charge (${b.idem}) the customer confirmed when it was no longer expected` },
    monto: b.monto, persona: b.payer, negocio: b.negocio, ciudad: b.ciudad, cerrada: { es: "Cerrada sola: el cliente confirmó el cobro del plan con su banco en ese momento.", en: "Closed by itself: the customer confirmed the plan charge with their bank at that moment." },
    detalle: { es: `el cliente confirmó con su banco el cobro del plan cuando ese cobro ya no se esperaba (${b.st}).`, en: `the customer confirmed the plan charge with their bank when that charge was no longer expected (${b.st}).` } }));
}
/* 9t5 · El cobro de ESTE período ya está hecho (la intención de su propósito, 'done') y el plan sigue esperándolo (activo, el mismo next_charge_on): en el
   flujo normal no pasa (el cierre marca hecho y avanza en la misma transacción); si pasa (un arreglo a mano, un fallo), antes era mudo y el plan quedaba
   atascado para siempre (cada barrido encontraba «ya», nunca avanzaba, las visitas seguían sin cobrarse). Decisión: el período ESTÁ pagado (Stripe lo
   cobró y el pago está en el libro), así que el plan se pone al día: el próximo cobro pasa al mes siguiente, SIN otro pago, con su evento y su
   auditoría, una vez (where next_charge_on = el período). Si ese cobro salió «sin aplicar» (el equipo de dinero tiene su offsession_unapplied y puede
   haberlo devuelto), no se pone al día: lo decide el equipo con esa alerta, que ya le llegó. Nunca otro cobro. */
async function periodoYaPagado(a: import("./cobro-fuera").Intencion): Promise<void> {
  if (await conMeses(db(), a.ref)) return; // KG + JP · un mes con cobro hecho y todavía abierto lo pasa a revisión cobrarMes
  const d = a.detalle as { next: string; day: number };
  if ((await db().query(`select 1 from money_alerts where kind = 'offsession_unapplied' and subject_id = $1`, [a.idem])).rowCount) return;
  const hoy = (await db().query<{ h: string }>(`select (now() at time zone ci.timezone)::date::text as h from plan_subscriptions s join cities ci on ci.id = s.city_id where s.id = $1::bigint`, [a.ref])).rows[0]?.h ?? d.next;
  let perd: Perdonada[] = [];
  await tx(async (c) => {
    const u = (await c.query<{ ciudad: string | null }>(`update plan_subscriptions set next_charge_on = $2::date, fail_count = 0, retry_on = null, updated_at = now()
                                                          where id = $1::bigint and next_charge_on = $3::date and status = 'active' returning city_id as ciudad`, [a.ref, primerCobro(mesSiguiente(d.next, d.day), d.day, hoy), d.next])).rows[0];
    if (!u) return;
    perd = await perdonadas(c, a.ref, primerCobro(mesSiguiente(d.next, d.day), d.day, hoy), mesSiguiente(d.next, d.day));
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'period_caught_up', 'system', $2::jsonb)`, [a.op, JSON.stringify(
      { es: `El cobro del ${d.next} ya estaba hecho (${money(a.monto)}): el plan se puso al día sin cobrar otra vez`, en: `The ${d.next} charge was already made (${money(a.monto)}): the plan caught up without charging again` })]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'plan.periodo_al_dia', 'plan_subscription', $1, $2, $3::jsonb)`,
      [a.ref, u.ciudad, JSON.stringify({ periodo: d.next, siguiente: primerCobro(mesSiguiente(d.next, d.day), d.day, hoy), cobro: a.pi, motivo: "el período ya estaba cobrado: no se cobra otra vez" })]);
  });
  await avisarPerdonadas(perd);
  const numero = (await db().query<{ n: string }>(`select number as n from operations where id = $1::bigint`, [a.op])).rows[0]?.n;
  if (numero) await volverRepuestas({ id: a.ref, numero }).catch(repuestaTarde);
}
/* El pago en el libro (el dinero salió, se haya aplicado o no) y su evento, en la transacción del cierre. */
async function pagoDelPlan(c: PoolClient, a: import("./cobro-fuera").Intencion, pi: string, marca: string | null, l4: string | null, aplicado: boolean): Promise<Tarde | null> {
  // Seguridad · S-02 (0471) · El pago va al libro con quién pide declarado, lo llame quien lo llame (el cierre, o «ya no aplicaba» de noAplica, que antes
  // lo anotaba sin declarar y la base no lo dejaba escribir). Respeta lo ya declarado.
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const seq = Number((await c.query<{ n: number }>(`select coalesce(max(seq), 0)::int + 1 as n from payments where operation_id = $1::bigint and kind = 'plan'`, [a.op])).rows[0]!.n);
  await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, payment_method)
                 values ($1::bigint, $2, $3, $4, 'plan', $5, 'card', $6, $7, $7, $8, 'captured', $9, $10, now(), $11, $12) on conflict (stripe_payment_intent) do nothing`,
    [a.op, a.payer, a.negocio, a.ciudad, seq, pi, a.monto, a.fee, marca, l4, pi.startsWith("pi_sim_"), a.pm]);
  const tarde = aplicado ? null : await cobroTrasCancelar(c, a.ref, pi);
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'payment_captured', 'system', $2::jsonb)`, [a.op, JSON.stringify(aplicado
    ? { es: `Cobro ${seq} del plan: ${money(a.monto)}`, en: `Plan charge ${seq}: ${money(a.monto)}` }
    : tarde?.que === "vuelve" ? { es: `Cobro del plan de ${money(a.monto)} que llegó con el plan ya cancelado: vuelve entero`, en: `Plan charge of ${money(a.monto)} that arrived after the plan was cancelled: it goes back in full` }
    : tarde ? { es: `Cobro del plan de ${money(a.monto)}: su visita ya se hizo`, en: `Plan charge of ${money(a.monto)}: its visit was already done` }
    : { es: `Cobro del plan de ${money(a.monto)} que llegó cuando el plan ya había cambiado: lo revisa To'Latino`, en: `Plan charge of ${money(a.monto)} that arrived after the plan changed: To'Latino reviews it` })]);
  return tarde;
}
/* Seguridad · S-117 · El cobro que se anota con el plan ya cancelado, en la misma transacción que lo anota. Lo decide la cuenta de siempre (visitaDelCobro) y, si vuelve, con la llave de
   siempre (llaveVisita): una vez, lo anote quien lo anote. Vuelve entero si no pagó nada: ninguna visita suya se dio ni sigue abierta (cancelar quitó la que venía). Si su visita ya se hizo,
   se queda. Lo demás (una abierta, otra de ese mes, un plan de meses fijos, una disputa, o la devolución no se pudo anotar) es null: lo decide el equipo con su alerta. Con registro por mes no decide nada: lo hace cierreDelMes con la fila de ese mes. El plan se lee aquí, ya con su cancelación guardada: después
   de cancelado no nace ni revive ninguna visita suya, así que lo leído no cambia. */
type Tarde = { que: "vuelve"; dev: string } | { que: "hecha" };
async function cobroTrasCancelar(c: PoolClient, sub: string, pi: string): Promise<Tarde | null> {
  const p = (await c.query<{ pid: string }>(`select p.id::text as pid from plan_subscriptions s join payments p on p.operation_id = s.operation_id and p.kind = 'plan' where s.id = $1::bigint and s.status = 'cancelled' and p.stripe_payment_intent = $2 and not exists (select 1 from plan_months m where m.plan_id = s.id)`, [sub, pi])).rows[0];
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const x = p ? await visitaDelCobro(c, p.pid) : null;
  if (!x) return null;
  if (x.que === "hecha") return { que: "hecha" };
  if (x.que !== "sin_dar" || x.vivas.length) return null;
  // El día de cobro puede caer después de la visita de su mes: si ese mes tiene otra que no se quitó, o el plan es de meses fijos (lo que se paga cada mes junta para las que vienen), no se sabe solo.
  if ((await c.query(`select 1 from plan_subscriptions s join cities ci on ci.id = s.city_id where s.id = $1::bigint and (s.visit_months is not null or exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = $2
      and v.status not in ('cancelled', 'declined', 'expired') and to_char(${DIA_PLAN("v", "ci.timezone")}, 'YYYY-MM') = to_char($3::date, 'YYYY-MM')))`, [x.sub, x.plan, x.desde])).rowCount) return null;
  const d = await (await import("./cobros")).anotarDevolucionPago(c, { paymentId: x.pid, centavos: x.monto, por: "policy", actorId: null, motivo: `Plan ${x.plan} cancelado: el cobro llegó después y no pagó ninguna visita`, idem: llaveVisita({ sub: x.sub, pid: x.pid }), nadieMira: true });
  return d.ok ? { que: "vuelve", dev: d.id } : null;
}
/* Ya guardado: sale a la pasarela. Si no contesta, la termina el barrido; si dice que no, alerta al equipo (nadieMira). Su aviso a la persona es el de toda devolución. */
async function mandarTarde(x: Tarde | null, numero: string): Promise<void> {
  if (x?.que === "vuelve") await (await import("./cobros")).ejecutarDevolucionPago(x.dev, { nadieMira: true }).catch((e) => console.error(`[planes] la devolución del cobro tardío del plan ${numero}: la retoma el barrido`, e));
}
/* Un «no» del banco: reintento a los 2 y 4 días; al tercero, el plan queda en pausa (sin visita) hasta que cambie la tarjeta.
   29 nov (LAUNCH 9q) · sinVerificar: el cobro no pasó porque el cliente no lo confirmó con su banco (la verificación venció o la rechazó): cuenta igual que
   un «no» (el calendario de reintentos y la pausa), pero la línea de tiempo y el aviso dicen eso (plan_sin_verificar, con lo que sigue: el día del
   reintento o la pausa), no «tu banco rechazó».
   29 nov (LAUNCH 9q «plan_fallo dice "lo intentamos otra vez en 2 días" también al tercer rechazo», 0245) · El «no» del banco también dice lo que sigue
   (plan_rechazo con {sigue}, el mismo de plan_sin_verificar): el día del reintento, o que el plan quedó en pausa y qué hacer. plan_fallo lo decía en 2 días
   también cuando el plan quedaba en pausa sin reintento. Guardián alrevesDineroDiceLoQuePaso (planRechazoDiceLoQueSigue).
   29 nov (LAUNCH 9q «La misma clase del corte (1) en el plan del Hogar», 0249) · falloPlan: UNA vez por intención. El rechazo de la intención deja lo que se
   debe (fail_step 'owed', cobro-fuera › DEBE_FALLO_SQL) en su misma sentencia; aquí se aplica en UNA transacción, con el plan y la intención bloqueados (en
   ese orden): el fallo contado, el reintento o la pausa, el renglón y las visitas que se quitan. Lo toman quien rechazó la intención (terminarCobroPlan), el
   plan antes de anotar otra (cobrarPeriodo) o barrerCobrosFuera pasada la gracia; quien llega segundo ya no la ve. Si el plan ya no esperaba ese mes (cambió
   de mes, se pausó o se canceló) o el cliente ya cambió la tarjeta (la de la intención no es la del plan: el cambio reintenta hoy con la nueva), se salta
   ('skipped') sin contar nada. Antes rechazoPlan iba aparte, después de rechazar en otra conexión: cortado en medio, el plan seguía activo y el barrido
   anotaba OTRA intención del mismo mes y la cobraba en el acto, sin el fallo ni el aviso.
   29 nov (revisión de Fable de 7e9b28f, 0251) · El aviso sale DESPUÉS de la transacción y dice lo que de verdad se aplicó (el día del reintento o la pausa, de
   lo que devolvió el update): se decide dentro, con el plan tomado, y queda anotado en la misma transacción (cobro-fuera › aplicarFallo, 'applied'); antes
   salía primero, con lo leído sin candado, y si el cliente cambiaba la tarjeta, pausaba o cancelaba en medio, prometía un reintento o una pausa que no se
   aplicaba. Si el proceso se corta entre confirmar y avisar, lo manda barrerCobrosFuera (avisarFallo), una vez. Guardián falloUnaVez; al revés
   alrevesFalloUnaVez. */
const SIGUE_PAUSA: Bi = { es: "Tu plan quedó en pausa: no hay visitas ni cobros hasta que cambies la tarjeta en tu plan.", en: "Your plan is paused: no visits or charges until you change the card in your plan." };
const sigueReintento = (retry: string): Bi => ({ es: `Lo intentamos otra vez el ${diaBi(retry).es}; si quieres, cambia la tarjeta en tu plan.`, en: `We try again on ${diaBi(retry).en}; if you want, change the card in your plan.` });
const SIGUE_REVISA: Bi = { es: "Es el mes de una visita que ya se dio: lo revisa To'Latino.", en: "It is the month of a visit that was already given: To'Latino reviews it." };
const NEGOCIO_PAUSA: Bi = { es: "Fue el tercer intento: el plan quedó en pausa y se quitaron sus visitas sin pagar. Sigue cuando el cliente cambie la tarjeta.", en: "It was the third attempt: the plan is paused and its unpaid visits were removed. It continues when the customer changes the card." };
const NEGOCIO_REVISA: Bi = { es: "Fue el tercer intento: lo revisa To'Latino.", en: "It was the third attempt: To'Latino reviews it." };
const SIGUE_SIN_TARJETA: Bi = { es: "Elige otra en tu plan para que siga.", en: "Choose another one in your plan so it continues." };
type FalloLeido = { ref: string; para: string; pm: string; err: string | null; op: string; st: string; next: string | null; spm: string; uid: string; num: string; plan: string; plan_en: string; meses: boolean; anulado: boolean };
const LEER_FALLO = `select q.ref_id as ref, q.purpose as para, q.pm, q.last_error as err, s.operation_id::text as op, case when m.state = 'open' then 'active' when m.id is not null then 'cerrado' else s.status end as st, case when m.id is not null then substring(q.purpose from 9) else s.next_charge_on::text end as next,
                          s.payment_method as spm, s.user_id::text as uid, o.number as num, o.details#>>'{svc,es}' as plan,
                          coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, m.id is not null as meses, s.status = 'cancelled' as anulado
                     from offsession_charges q join plan_subscriptions s on s.id = q.ref_id::bigint join operations o on o.id = s.operation_id
                     left join plan_months m on m.plan_id = s.id and to_char(m.month, 'YYYY-MM') = substring(q.purpose from 9 for 7)
                    where q.id = $1::bigint and q.kind = 'plan'`;
/* ¿El plan todavía espera ESE mes con ESA tarjeta? (activo, el mismo período y la misma tarjeta de la intención). Se mira dentro de la transacción. Con registro por mes, «espera» es que la fila
   de ese mes siga abierta (LEER_FALLO lo dice en st y next), aunque el plan esté en pausa de un mes o cancelado. */
const esperaFallo = (x: FalloLeido) => x.st === "active" && x.para === `periodo-${x.next}` && x.spm === x.pm;
export async function falloPlan(id: string): Promise<void> {
  const CF = await import("./cobro-fuera");
  const ref = (await db().query<{ ref: string }>(`select ref_id as ref from offsession_charges where id = $1::bigint and kind = 'plan' and fail_step = 'owed'`, [id])).rows[0]?.ref;
  let sinCobro: Perdonada | null = null;
  if (ref) await tx(async (c) => {
    await candadoCitas(c, ref); // las citas, antes que el plan
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
    // El plan y después la intención (el orden de los dos candados es siempre ese aquí); lo que se decide, con los dos tomados.
    await c.query(`select 1 from plan_subscriptions where id = $1::bigint for update`, [ref]);
    if (!(await CF.tomarFallo(c, id))) return;
    const y = (await c.query<FalloLeido>(LEER_FALLO, [id])).rows[0];
    if (!y || !esperaFallo(y)) { await CF.cerrarFallo(c, id, false); return; }
    const sinVerificar = y.err === "plan_sin_verificar", sinTarjeta = noEstaGuardada(y.err ?? undefined), plan: Bi = { es: y.plan, en: y.plan_en };
    const u = (await c.query<{ fails: number; pausa: boolean; retry: string | null }>(
      `update plan_subscriptions s set fail_count = s.fail_count + 1, retry_on = case when s.fail_count + 1 >= 3 then null else (now() at time zone ci.timezone)::date + 2 end,
              status = case when s.fail_count + 1 >= 3 and s.status <> 'cancelled' then 'paused' else s.status end, paused_until = case when s.status = 'paused' and s.fail_count + 1 < 3 then s.paused_until end, updated_at = now()
         from cities ci where ci.id = s.city_id and s.id = $1::bigint and (s.status = 'active' or $2::boolean) returning s.fail_count as fails, s.status = 'paused' and s.fail_count >= 3 as pausa, s.retry_on::text as retry`, [y.ref, y.meses])).rows[0]!;
    if (y.anulado && !u.retry) sinCobro = await mesSinCobrar(c, y.ref);
    // S-110 · El plan sigue, pero su visita de ese mes ya se dio (o contó): el equipo se entera al tercer «no». El mes sigue abierto y se cobra cuando se cambie la tarjeta.
    else if (!u.retry && y.meses && (await mesDelCobro(c, y.ref, y.para.slice(8, 15)))?.dada) sinCobro = await dadaSinCobrar(c, y.ref, `${y.para.slice(8, 15)}-01`);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'payment_failed', 'system', $2::jsonb)`, [y.op, JSON.stringify({ ...(sinVerificar
      ? (u.pausa ? { es: "El cliente no confirmó el cobro con su banco: tercer cobro que no pasa, plan en pausa", en: "The customer did not confirm the charge with their bank: third charge that did not go through, plan paused" }
        : { es: `El cliente no confirmó el cobro con su banco (intento ${u.fails})`, en: `The customer did not confirm the charge with their bank (attempt ${u.fails})` })
      : sinTarjeta ? { es: `El cobro no se hizo: la tarjeta del plan ya no está guardada (intento ${u.fails}${u.pausa ? ", plan en pausa" : ""})`, en: `The charge was not made: the plan card is no longer saved (attempt ${u.fails}${u.pausa ? ", plan paused" : ""})` }
      : u.pausa ? { es: "El banco rechazó el cobro 3 veces: plan en pausa", en: "The bank declined 3 times: plan paused" } : { es: `El banco rechazó el cobro (intento ${u.fails})`, en: `The bank declined the charge (attempt ${u.fails})` }), cobro: id })]);
    if (u.pausa) await c.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'plan_pausa' where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed' and scheduled_at > now() and number <> all($2::text[])`, [y.num, await repuestasPagadas(c, y.num)]).then(() => soltarRepuestas(c, y.num, true));
    // Lo que dice el aviso es lo que se acaba de aplicar.
    const sigue = u.pausa || !u.retry ? SIGUE_PAUSA : sigueReintento(u.retry);
    // KG + JP (caso 9) · Con registro por mes, el «no» también se le dice al negocio, con la fecha: él decide si va.
    if (y.meses && !sinTarjeta) {
      await recalcular(c, y.ref);
      const b = (await c.query<{ biz: string; cl: string | null; visita: string | null }>(`select s.business_id as biz, nullif(u.first_name, '') as cl, (select min((v.scheduled_at at time zone ci.timezone)::date)::text from operations v where v.kind = 'appointment' and v.details->>'plan' = $2 and v.status = 'confirmed' and (v.scheduled_at at time zone ci.timezone)::date >= (now() at time zone ci.timezone)::date
          and plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) = ($3 || '-01')::date) as visita from plan_subscriptions s join users u on u.id = s.user_id join cities ci on ci.id = s.city_id where s.id = $1::bigint`, [y.ref, y.num, y.para.slice(8, 15)])).rows[0]!;
      const que: Bi = !u.retry ? (y.anulado ? NEGOCIO_REVISA : NEGOCIO_PAUSA) : { es: `Lo intentamos otra vez el ${diaBi(u.retry).es}.`, en: `We try again on ${diaBi(u.retry).en}.` };
      const va: Bi = b.visita && u.retry ? { es: ` Su visita del ${diaBi(b.visita).es} todavía no está pagada: tú decides si vas.`, en: ` Their visit on ${diaBi(b.visita).en} is not paid yet: you decide whether to go.` } : { es: "", en: "" };
      await CF.aplicarFallo(c, id, [{ a: "u", quien: y.uid, tpl: sinVerificar ? "plan_sin_verificar" : "plan_rechazo", v: { plan, sigue: y.anulado && !u.retry ? SIGUE_REVISA : sigue }, href: `/plan/${y.num}`, ref: ["plan", y.num], unaVez: `plan_fallo:${id}` },
        { a: "b", quien: b.biz, tpl: "biz_plan_no_cobro", v: { cliente: b.cl ?? { es: "un cliente", en: "a customer" }, plan, sigue: { es: que.es + va.es, en: que.en + va.en } }, href: `/panel/${b.biz}/hoy`, ref: ["plan", y.num], unaVez: `plan_fallo_negocio:${id}` }]);
      return;
    }
    // POR-2 · La tarjeta ya no está: no es un «no» del banco. A cada parte una vez por mes del plan (no por intento); al negocio, sin datos de la tarjeta.
    // 25 dic · El intento que lo deja en pausa sí avisa otra vez, con su propia llave (la intención): ese día el plan se para y se quitan sus visitas.
    if (sinTarjeta) {
      const p = (await c.query<{ biz: string; cl: string | null }>(`select s.business_id as biz, nullif(u.first_name, '') as cl from plan_subscriptions s join users u on u.id = s.user_id where s.id = $1::bigint`, [y.ref])).rows[0]!, unaVez = u.pausa ? `plan_sin_tarjeta:${y.ref}:pausa:${id}` : `plan_sin_tarjeta:${y.ref}:${y.next}`;
      await CF.aplicarFallo(c, id, [{ a: "u", quien: y.uid, tpl: "plan_sin_tarjeta", v: { plan, sigue: u.pausa ? SIGUE_PAUSA : SIGUE_SIN_TARJETA }, href: `/plan/${y.num}`, ref: ["plan", y.num], unaVez },
        { a: "b", quien: p.biz, tpl: u.pausa ? "biz_plan_sin_tarjeta_pausa" : "biz_plan_sin_tarjeta", v: { cliente: p.cl ?? { es: "un cliente", en: "a customer" }, plan }, href: `/panel/${p.biz}/hoy`, ref: ["plan", y.num], unaVez }]);
      return;
    }
    // HGR-32 · Al tercer «no» el plan queda en pausa y sin visitas: el negocio se entera también cuando no lleva registro por mes.
    const n = u.pausa ? (await c.query<{ biz: string; cl: string | null }>(`select s.business_id as biz, nullif(u.first_name, '') as cl from plan_subscriptions s join users u on u.id = s.user_id where s.id = $1::bigint`, [y.ref])).rows[0]! : null;
    const alNegocio = n ? [{ a: "b" as const, quien: n.biz, tpl: "biz_plan_no_cobro", v: { cliente: n.cl ?? { es: "un cliente", en: "a customer" }, plan, sigue: NEGOCIO_PAUSA }, href: `/panel/${n.biz}/hoy`, ref: ["plan", y.num] as [string, string], unaVez: `plan_fallo_negocio:${id}` }] : [];
    await CF.aplicarFallo(c, id, [...alNegocio, { a: "u", quien: y.uid, tpl: sinVerificar ? "plan_sin_verificar" : "plan_rechazo", v: { plan, sigue }, href: `/plan/${y.num}`, ref: ["plan", y.num], unaVez: `plan_fallo:${id}` }]);
  });
  if (sinCobro) await avisarPerdonadas([sinCobro]);
  await CF.avisarFallo(id);
}

/* 29 nov (LAUNCH 9q «El plan del Hogar cuenta "el negocio no tiene cuenta de cobro" como un "no" del banco», 0249; DECISIÓN TOMADA en docs/REVISION.md) ·
   El negocio sin cuenta de cobro (Stripe sin charges_enabled) no es un «no» del banco del cliente: antes contaba como un intento fallido (rechazoPlan) y el
   cliente leía «Tu banco rechazó el cobro» y, al tercero, que cambiara la tarjeta, cuando el problema era del negocio. Ahora el plan ESPERA la cuenta del
   negocio: en pausa sin contar un fallo (status 'paused', paused_until nulo y account_wait_at), sin visitas (las que vienen se quitan) ni cobros, con el
   aviso al cliente (plan_espera_negocio: no tiene que hacer nada), al negocio (biz_plan_sin_cuenta: que conecte su cuenta en Cobros y plan) y una alerta al
   equipo (account_missing, una por negocio mientras tenga planes esperando). Cuando el negocio conecta su cuenta, el plan sigue solo (siguePorCuenta). Con
   la tarjeta de la plataforma apagada (pasarela.modo() «apagado») no se cobra a nadie: no es del negocio y nada cambia. La pantalla del plan, el panel y el
   Super Admin lo dicen con su texto.
   29 nov (revisión de Fable de 7e9b28f, 0251) · La espera se decide en UNA transacción (solo si el plan seguía activo en ese mes) y los avisos salen DESPUÉS:
   quedan anotados en la misma transacción (plan_subscriptions.notice_owed) y los manda avisosPlan (una vez cada uno, su llave: el plan y el mes); si el
   proceso se corta entre confirmar y avisar, los manda el barrido del plan (TOCA_PLAN toma el plan con avisos debidos). Antes salían primero y, si el cliente
   cancelaba o pausaba en medio, decían una espera que no pasó. Guardián planSinCuentaNoEsDelBanco; al revés alrevesFalloUnaVez; din9t4 (11). */
/* Decisión DE · Lo que dice un plan en pausa por su razón (pause_reason), sin decir por qué falta el negocio. */
export const PLAN_PARADO: Record<"negocio" | "cuenta" | "servicio", Bi> = {
  negocio: { es: "El negocio no está dando servicio por ahora: no se te cobra nada. Si ya pagaste una visita, sigue en pie. Tu plan sigue solo cuando el negocio vuelva, y te avisamos.", en: "The business is not giving service right now: you are not charged. If you already paid for a visit, it still stands. Your plan continues by itself when the business is back, and we will let you know." },
  cuenta: { es: "Tu cuenta se está borrando: tu plan no cobra más. Si lo pediste tú y cambiaste de idea, cancela el borrado en tu perfil y toca «Reanudar».", en: "Your account is being deleted: your plan does not charge anymore. If you asked for it and changed your mind, cancel the deletion in your profile and tap “Resume”." },
  servicio: { es: "El servicio de tu plan no está disponible por ahora: no se te cobra nada y no hay visitas. Si ya pagaste una visita que no se dio, la revisa To'Latino. Te avisamos si tu plan sigue.", en: "Your plan's service is not available right now: you are not charged and there are no visits. If you already paid for a visit that did not happen, To'Latino reviews it. We will let you know if your plan continues." },
};
export const PLAN_ESPERA_REANUDAR: Bi = { es: "Tu plan espera a que el negocio conecte su cuenta de cobro: sigue solo cuando la conecte y te avisamos.", en: "Your plan is waiting for the business to connect its payout account: it continues by itself once they do, and we will let you know." };
const PLAN_FIJO_SIN_PAUSA: Bi = { es: "Este plan solo tiene visitas en meses fijos y no se puede pausar un mes. Puedes cambiar de día la próxima visita o cancelar el plan.", en: "This plan only has visits in fixed months and cannot be paused for a month. You can change the day of the next visit or cancel the plan." };
type AvisosPlan = { avisos: Array<import("./cobro-fuera").AvisoDebido>; alerta?: { sujeto: string; negocio: string; ciudad: string; monto: number; detalle: Bi }; desde: string };
async function esperaCuenta(subId: string, s: { op: string; num: string; biz: string; uid: string; city: string; cents: number; next: string }): Promise<void> {
  if (pasarela.modo() === "apagado") return;
  const hecho = await tx(async (c) => {
    await candadoCitas(c, subId);
    const n = (await c.query<{ plan: string; plan_en: string; negocio: string; cl: string | null }>(
      `select o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, b.name as negocio, nullif(u.first_name, '') as cl
         from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id where o.id = $1::bigint`, [s.op])).rows[0];
    if (!n) return false;
    const plan: Bi = { es: n.plan, en: n.plan_en }, llave = `plan_sin_cuenta:${subId}:${s.next}`;
    const debe: AvisosPlan = { desde: new Date().toISOString(), avisos: [
      { a: "u", quien: s.uid, tpl: "plan_espera_negocio", v: { plan, negocio: n.negocio }, href: `/plan/${s.num}`, ref: ["plan", s.num], unaVez: llave },
      { a: "b", quien: s.biz, tpl: "biz_plan_sin_cuenta", v: { cliente: n.cl ?? { es: "un cliente", en: "a customer" }, plan }, href: `/panel/${s.biz}/cobros`, ref: ["plan", s.num], unaVez: llave }],
      alerta: { sujeto: `cuenta:${s.biz}:${subId}:${s.next}`, negocio: s.biz, ciudad: s.city, monto: s.cents, detalle: {
        es: `${n.negocio} tiene planes del Hogar y no tiene su cuenta de cobro conectada (Stripe): el cobro del mes del plan ${s.num} (${money(s.cents)}) no se pudo hacer. Sus planes esperan sin visitas ni cobros hasta que la conecte (Cobros y plan); al negocio y al cliente ya se les avisó. Si no la conecta, llámalo.`,
        en: `${n.negocio} has Home plans and no payout account connected (Stripe): the monthly charge of plan ${s.num} (${money(s.cents)}) could not be made. Its plans wait with no visits or charges until it connects it (Payouts and plan); the business and the customer were notified. If it does not connect it, call them.` } } };
    const u = await c.query(`update plan_subscriptions set status = 'paused', paused_until = null, account_wait_at = now(), notice_owed = $3::jsonb, updated_at = now() where id = $1::bigint and status = 'active' and next_charge_on = $2::date`,
      [subId, s.next, JSON.stringify(debe)]);
    if (!u.rowCount) return false;
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'plan_on_hold', 'system', $2::jsonb)`, [s.op, JSON.stringify(
      { es: `El negocio no tiene su cuenta de cobro conectada: el cobro de ${money(s.cents)} no se hizo y el plan espera sin visitas ni cobros`, en: `The business has no payout account connected: the ${money(s.cents)} charge was not made and the plan waits with no visits or charges` })]);
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'plan_sin_cuenta' where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed' and scheduled_at > now() and number <> all($2::text[])`, [s.num, await repuestasPagadas(c, s.num)]);
    await soltarRepuestas(c, s.num, true);
    await pararSinMarcar(c, subId); // plan-parada: que pasara su hora no basta para cobrar ese mes
    return true;
  });
  if (hecho) await avisosPlan(subId);
}
/* Los avisos que debe el plan por su espera (notice_owed): cada uno con su llave unaVez y la alerta del equipo, una por negocio mientras tenga planes
   esperando (con una abierta, este plan se suma a ella sin otro aviso al equipo); vaciados cuando quedaron (solo si nadie anotó otros mientras tanto).
   Uno que no queda se reintenta en su turno; pasadas AVISO_FALLO_HORAS, la alerta notice_stuck espera:<plan> y se vacían. Lo llaman quien decidió la
   espera o el seguir, justo después, y unPlan (el barrido del plan, por TOCA_PLAN, y abrir el plan) si el proceso se cortó en medio.
   29 nov (LAUNCH 9q «0249: lo que queda» (1), 0253) · Su turno: nunca intentados (avisos nuevos: la base deja los intentos en cero) o pasado notice_next_at.
   El intento que no quedó se cuenta (una vez: solo si nadie lo contó ni cambió los avisos desde que se leyeron) con su próximo turno, como avisarFallo
   (cobro-fuera › esperaAviso: 1, 5, 15 y 30 minutos, después cada 30, nunca más allá de AVISO_FALLO_HORAS desde `desde`). Antes, cada minuto. */
export async function avisosPlan(subId: string): Promise<void> {
  const CF = await import("./cobro-fuera"), AL = await import("./dinero-alertas");
  const x = (await db().query<{ n: AvisosPlan; t: number; viejo: boolean }>(
    `select notice_owed as n, notice_tries::int as t, (notice_owed->>'desde')::timestamptz < now() - make_interval(hours => $2::int) as viejo
       from plan_subscriptions where id = $1::bigint and notice_owed is not null and (notice_next_at is null or notice_next_at <= now())`, [subId, CF.AVISO_FALLO_HORAS])).rows[0];
  if (!x) return;
  const ok = await CF.mandarAvisos(x.n.avisos ?? []);
  const al = x.n.alerta;
  if (al) {
    // E2 (LAUNCH 9q «0249: lo que queda» (6)) · «¿Hay una abierta?» y anotarla, juntas y con el candado del negocio (de transacción): dos planes del mismo
    // negocio que empiezan a esperar a la vez abrían dos account_missing (cada una con su sujeto). El aviso al equipo, después del commit. Guardián
    // planSinCuentaNoEsDelBanco.
    const nueva = await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtextextended('account_missing:' || $1::text, 0))`, [al.negocio]);
      const abierta = (await c.query(`select 1 from money_alerts a where a.kind = 'account_missing' and a.business_id = $1
                                         and coalesce((select m.action from money_alert_notes m where m.alert_id = a.id order by m.at desc, m.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano') limit 1`, [al.negocio])).rowCount;
      if (abierta) return false;
      // Una por sujeto (la de este plan y mes, si ya existe, no se abre otra ni se reabre), dentro de la transacción del candado.
      return AL.anotarNuevaEnTx(c, "account_missing", al.sujeto, { monto: al.monto, detalle: al.detalle, negocio: al.negocio, ciudad: al.ciudad });
    });
    if (nueva) await AL.avisarAlEquipo("account_missing", { detalle: al.detalle, ciudad: al.ciudad });
  }
  if (!ok && !x.viejo) {
    await db().query(`update plan_subscriptions set notice_tries = notice_tries + 1,
                             notice_next_at = least(now() + make_interval(mins => $4::int), (notice_owed->>'desde')::timestamptz + make_interval(hours => $5::int))
                       where id = $1::bigint and notice_owed = $2::jsonb and notice_tries = $3::int`, [subId, JSON.stringify(x.n), x.t, CF.esperaAviso(x.t), CF.AVISO_FALLO_HORAS]);
    return;
  }
  if (!ok) await AL.alertar("notice_stuck", `espera:${subId}:${x.n.desde}`, { monto: al?.monto ?? 0, negocio: al?.negocio ?? null, ciudad: al?.ciudad ?? null, detalle: {
    es: `Plan del Hogar (${x.n.avisos.map((a) => a.tpl).join(", ")}): sus avisos no llegaron después de ${CF.AVISO_FALLO_HORAS} h de reintentos y el barrido ya no los manda. Díselo tú.`,
    en: `Home plan (${x.n.avisos.map((a) => a.tpl).join(", ")}): its notices did not arrive after ${CF.AVISO_FALLO_HORAS} h of retries and the sweep no longer sends them. Tell them yourself.` } });
  await db().query(`update plan_subscriptions set notice_owed = null where id = $1::bigint and notice_owed = $2::jsonb`, [subId, JSON.stringify(x.n)]);
}
/* La espera termina sola cuando el negocio ya tiene su cuenta de cobro: el plan sigue como «Reanudar» (la próxima visita después de hoy y su cobro ese día;
   sin fallos ni reintento; los meses que esperó no se cobran ni se dan) y al cliente le llega plan_sigue (anotado en la misma transacción, mandado después;
   su llave: la espera). Una vez (where status = 'paused' and account_wait_at). */
async function siguePorCuenta(x: { id: string; numero: string }, hoy: string): Promise<void> {
  const w = (await db().query<{ biz: string; dow: number; nth: number; meses: number[] | null; desde: string; uid: string; op: string; plan: string; plan_en: string; negocio: string }>(
    `select s.business_id as biz, s.dow, s.nth, s.visit_months as meses, extract(epoch from s.account_wait_at)::bigint::text as desde, s.user_id::text as uid, s.operation_id::text as op,
            o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, b.name as negocio
       from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id where s.id = $1::bigint and s.status = 'paused' and s.account_wait_at is not null`, [x.id])).rows[0];
  if (!w || !(await cuentaDe(db(), w.biz))) return;
  if (!(await puedeCobrarNuevo({ negocio: w.biz, persona: w.uid })).ok) return; // Decisión DE · con una de las partes fuera no sigue ni se le dice que sigue
  if ((await db().query(`select 1 where ${PLAN_SIN_SERVICIO("$1::bigint")}`, [x.id])).rowCount) return; // S-46
  const next = siguienteVisita(hoy, w.dow, w.nth, w.meses);
  const debe: AvisosPlan = { desde: new Date().toISOString(), avisos: [{ a: "u", quien: w.uid, tpl: "plan_sigue", v: { plan: { es: w.plan, en: w.plan_en }, negocio: w.negocio, dia: diaBi(next) },
    href: `/plan/${x.numero}`, ref: ["plan", x.numero], unaVez: `plan_sigue:${x.id}:${w.desde}` }] };
  let perd: Perdonada[] = [];
  const hecho = await tx(async (c) => {
    await candadoCitas(c, x.id);
    perd = await perdonadas(c, x.id, next);
    const u = await c.query(`update plan_subscriptions set status = 'active', account_wait_at = null, paused_until = null, next_visit_on = $2::date, next_charge_on = greatest(coalesce(next_charge_on, $2::date), $2::date),
                                    retry_on = null, fail_count = 0, notice_owed = $3::jsonb, updated_at = now() where id = $1::bigint and status = 'paused' and account_wait_at is not null`, [x.id, next, JSON.stringify(debe)]);
    if (!u.rowCount) return false;
    await pararSinMarcar(c, x.id);
    await mesesAlDia(c, x, ENTORNO); // como en seguirPlanDelNegocio, antes de que toque ningún cobro
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'plan_resumed', 'system', $2::jsonb)`, [w.op, JSON.stringify(
      { es: `El negocio ya tiene su cuenta de cobro: el plan sigue (próxima visita el ${next}; ese día se cobra)`, en: `The business now has its payout account: the plan continues (next visit on ${next}; charged that day)` })]);
    return true;
  });
  await avisarPerdonadas(perd);
  if (hecho) await avisosPlan(x.id);
}

/* ── La persona: saltar la próxima, pausar un mes, reanudar, cancelar, cambiar la tarjeta ── */
/* 29 nov (LAUNCH 9q, revisión de 0243) · Lo que lee quien quiere cambiar la tarjeta mientras el cobro del mes espera al banco o va en camino (planCliente ›
   tarjeta). Como la renta (rentas › rentaCliente y caminoOtro): «en unos minutos» solo dentro de la gracia; después, que Stripe todavía no contesta y se
   sigue intentando, o que lo revisa To'Latino (con su alerta, o pasado HORAS_LLAVE). */
const PLAN_BANCO: Bi = { es: "Tu banco está esperando que confirmes el cobro de tu plan. Confírmalo con «Confirmar con mi banco»; si no lo confirmas, no se cobra nada y después puedes cambiar la tarjeta.",
  en: "Your bank is waiting for you to confirm your plan charge. Confirm it with «Confirm with my bank»; if you do not, nothing is charged and you can change the card afterwards." };
export const PLAN_CAMINO_GRACIA_MIN = 10;
const PLAN_CAMINO: Bi = { es: "Hay un cobro de tu plan en camino: se termina solo en unos minutos. Vuelve a intentarlo después.", en: "A charge for your plan is on its way: it finishes by itself in a few minutes. Try again afterwards." };
const PLAN_CAMINO_LENTO: Bi = { es: "Hay un cobro de tu plan que Stripe todavía no contesta. Se sigue intentando solo, sin cobrar dos veces, y si no se resuelve lo revisa To'Latino. Vuelve a intentarlo más tarde.",
  en: "A charge for your plan has not been answered by Stripe yet. It keeps being retried by itself, never charged twice, and if it does not resolve, To'Latino reviews it. Try again later." };
const PLAN_CAMINO_REVISA: Bi = { es: "Hay un cobro de tu plan sin respuesta de Stripe: lo revisa To'Latino. No se cobra dos veces; vuelve a intentarlo cuando se resuelva.",
  en: "A charge for your plan has no answer from Stripe: To'Latino reviews it. Nothing is charged twice; try again once it is resolved." };
/* Decisión DE y EB · Qué pasó con lo que pagó UN cobro del plan. La única que lo decide: la usan cancelar (visitaSinDar) y el barrido de las que nadie marcó.
   Son de un cobro las visitas entre su período y el del cobro siguiente (o el próximo cobro del plan); la que repone a otra es del cobro de la primera.
   - hecha: alguna se cerró (también «No había nadie»; no la que ya se repuso, details.repuestaPor: de esa manda la nueva)  - en_curso: alguna empezó y sigue abierta  - disputa: el banco tiene una abierta de ese cobro (S-98; lo que ya devolvió no se cuenta en monto)  - devuelto: ya no queda nada de él
   - duda: una pasó su hora sin marcar, o espera un cambio  - equipo (dato aparte): su mes ya está en revisión  - sin_dar: ninguna se dio.   vivas: las que siguen abiertas.
   KG + JP · Con registro por mes manda la fila: el cobro es del mes de su fila y sus visitas son las de ese mes. Sin filas, por fechas.
   Se llama con el candado de las citas del negocio (cita:<negocio>), que va antes que el del plan. Guardián parteQueSeVa. */
type DelCobro = { pid: string; sub: string; plan: string; uid: string; monto: number; biz: string; city: string; que: "hecha" | "en_curso" | "disputa" | "devuelto" | "duda" | "sin_dar"; ultimo: boolean; equipo: boolean; vivas: string[]; desde: string; recibida: boolean };
/* Sobre s (id, op, num, tz: el plan y la hora de su ciudad). Las citas de ese plan con el día de la primera de su cadena de reposiciones. */
const VISITAS_DEL_PLAN = `(with recursive k as (
     select v.id, v.status, v.status_detail, v.scheduled_at, v.status = 'cancelled' and v.details ? 'cuenta' as contada, plan_mes_de_visita(v.details, v.scheduled_at, s.tz) as mes, v.details ? 'repuestaPor' as repuesta, (v.scheduled_at at time zone s.tz)::date as dia, v.details->>'repone' as de, 0 as n from operations v where v.kind = 'appointment' and v.details->>'plan' = s.num
     union all select k.id, k.status, k.status_detail, k.scheduled_at, k.contada, k.mes, k.repuesta, (a.scheduled_at at time zone s.tz)::date, a.details->>'repone', k.n + 1 from k join operations a on a.number = k.de and a.kind = 'appointment' and a.details->>'plan' = s.num where k.n < 20)
   select distinct on (id) id, status, status_detail, scheduled_at, contada, mes, repuesta, dia from k order by id, n desc)`;
/* Sus cobros aplicados, cada uno con el día en que empieza su período. */
export const COBROS_DEL_PLAN = `(select p.id, p.seq, p.amount_cents, p.refunded_cents, coalesce((select m.month from plan_months m where m.payment_id = p.id and m.state <> 'moved' limit 1), (q.detail->>'next')::date, (p.captured_at at time zone s.tz)::date) as desde
     from payments p left join offsession_charges q on q.kind = 'plan' and q.ref_id = s.id::text and q.stripe_pi = p.stripe_payment_intent
    where p.operation_id = s.op and p.kind = 'plan' and p.status in ('captured', 'partially_refunded', 'refunded')
      and not exists (select 1 from money_alerts m where m.kind = 'offsession_unapplied' and m.subject_id = q.idem_key))`;
async function visitaDelCobro(c: PoolClient, pid: string): Promise<DelCobro | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" }); // los cobros tienen RLS
  const r = (await c.query<Omit<DelCobro, "que" | "vivas"> & { hecha: boolean; en_curso: boolean; duda: boolean; disputa: boolean; vivas: string[] | null }>(
    `with s as (select s.id, s.operation_id as op, s.next_charge_on as cobro, s.business_id as biz, s.city_id as city, s.user_id as uid, o.number as num, ci.timezone as tz, exists (select 1 from plan_months m where m.plan_id = s.id) as filas
                  from payments x join plan_subscriptions s on s.operation_id = x.operation_id join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id where x.id = $1::bigint and x.kind = 'plan')
     select p.id::text as pid, s.id::text as sub, s.num as plan, s.uid::text as uid, cobro_queda(p.id) as monto, p.desde::text as desde, s.biz, s.city, coalesce(v.hecha, false) as hecha, coalesce(v.recibida, false) as recibida, coalesce(v.en_curso, false) as en_curso, coalesce(v.duda, false) as duda, v.vivas,
            cobro_en_disputa(p.id) as disputa, -- S-98 · lo que el banco ya devolvió no se cuenta (cobro_queda)
            exists (select 1 from plan_months m where m.payment_id = p.id and m.state = 'review') as equipo,
            not exists (select 1 from ${COBROS_DEL_PLAN} z where (z.seq, z.id) > (p.seq, p.id)) as ultimo
       from s join lateral ${COBROS_DEL_PLAN} p on p.id = $1::bigint
       left join lateral (select min(z.desde) as dia from ${COBROS_DEL_PLAN} z where z.desde > p.desde) sig on true
       left join lateral (select bool_or(v.status = 'done' or v.contada) as hecha, bool_or(v.status = 'confirmed' and coalesce(v.status_detail, '') <> '') as en_curso, bool_or(v.scheduled_at <= now() or v.status = 'change_proposed') as duda,
                                 bool_or(v.status = 'done' and coalesce(v.status_detail, '') <> 'noshow') as recibida,
                                 array_agg(v.id::text) filter (where v.status not in ('done', 'cancelled')) as vivas
                            from ${VISITAS_DEL_PLAN} v where (v.status in ('pending', 'confirmed', 'change_proposed', 'done') or (s.filas and v.contada)) and not v.repuesta and case when s.filas then v.mes = p.desde else v.dia >= p.desde and v.dia < coalesce(sig.dia, s.cobro, 'infinity'::date) end) v on true`, [pid])).rows[0];
  if (!r) return null;
  const que = r.monto <= 0 ? "devuelto" : r.hecha ? "hecha" : r.en_curso ? "en_curso" : r.disputa ? "disputa" : r.duda ? "duda" : "sin_dar";
  return { pid: r.pid, sub: r.sub, plan: r.plan, uid: r.uid, monto: r.monto, biz: r.biz, city: r.city, que, ultimo: r.ultimo, equipo: r.equipo, vivas: r.vivas ?? [], desde: r.desde, recibida: r.recibida };
}
/* La llave de lo que vuelve por ese cobro: una sola, la pida quien la pida. */
const llaveVisita = (x: { sub: string; pid: string }) => `plan-cx-${x.sub}-${x.pid}`;
/* Decisión DE · Al cancelar con el negocio ido: el último cobro aplicado del plan si pagó una visita que no se dio (la próxima cae antes del próximo cobro). También la pagada que sigue en pie después de saltar o pausar el mes siguiente (HOG-6): ahí la próxima ya no cae antes del próximo cobro. Con el negocio
   vivo, null: cancelar es como siempre. revisar: hay una visita cuya hora ya pasó y nadie cerró: no se sabe si se dio y lo decide el equipo. Con una disputa abierta no sale sola: la ve el equipo
   (S-98); lo que el banco ya devolvió no se cuenta. */
async function visitaSinDar(c: PoolClient, subId: string, previo = false): Promise<{ pid: string; monto: number; biz: string; city: string; revisar: boolean; equipo: boolean; desde: string; disputa: boolean } | null> {
  const p = (await c.query<{ pid: string }>(
    `with s as (select s.id, s.operation_id as op, ci.timezone as tz from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id
                 where s.id = $1::bigint and s.charges_ok > 0 and (s.next_visit_on < s.next_charge_on or exists (select 1 from operations w where w.kind = 'appointment' and w.details->>'plan' = o.number and w.status = 'confirmed' and (w.details ? 'repone' or (w.scheduled_at at time zone ci.timezone)::date < s.next_charge_on))
                        or exists (select 1 from plan_months m where m.plan_id = s.id and m.state in ('paid', 'review') and m.payment_id is not null))
                   and ($2::boolean or negocio_se_fue(s.business_id)))
     select p.id::text as pid from s join lateral (select z.id from ${COBROS_DEL_PLAN} z order by z.seq desc, z.id desc limit 1) p on true`, [subId, previo])).rows[0];
  const r = p ? await visitaDelCobro(c, p.pid) : null;
  return r && (r.que === "sin_dar" || r.que === "duda" || r.que === "disputa") ? { pid: r.pid, monto: r.monto, biz: r.biz, city: r.city, desde: r.desde, equipo: r.equipo, revisar: r.que !== "sin_dar" || r.equipo, disputa: r.que === "disputa" } : null;
}

/* ── Decisión EB · La visita pagada que nadie marcó, de un negocio que ya no da servicio ── */
/* Al pasar su hora se avisa al negocio, que tiene plan_sinhecha_h horas (Configuración) para marcarla: suspendido también puede cerrar lo que aceptó. Si no la marca, vuelve
   entero lo pagado de ese cobro, una vez (la llave de visitaDelCobro, la misma que si el cliente cancela), con aviso a los dos. Empezada o con el cobro en disputa: decide el equipo.
   Si el negocio volvió, nada de esto corre: su visita sigue la regla de cualquier cita, y si se va otra vez el plazo empieza de nuevo. Lo ya decidido (details.sinMarcarFin)
   y lo que espera su plazo no ocupan la vuelta. */
const FIN_VISITA = `(v.scheduled_at + make_interval(mins => coalesce(v.duration_min, 120)))`;
const VISITAS_IDAS = `with ido as materialized (select b.id from cities c join businesses b on b.city_id = c.id and b.status in ('suspended', 'closed')
       union select m.business_id from users u join business_members m on m.user_id = u.id and m.kind = 'owner' where u.delete_at is not null and u.status <> 'merged'),
     fuera as materialized (select distinct i.id from ido i join plan_subscriptions s on s.business_id = i.id where negocio_se_fue(i.id))
  select v.id::text, v.number as numero from fuera f join operations v on v.business_id = f.id and v.kind = 'appointment' and v.scheduled_at < now()
   where v.status = 'confirmed' and coalesce(v.status_detail, '') <> 'ready' and coalesce(v.details->>'plan', '') <> '' and ${FIN_VISITA} < now() and not (v.details ? 'sinMarcarFin')
     and (not (v.details ? 'sinMarcar') or (v.details->>'sinMarcar')::timestamptz > now() - interval '1 hour' or (v.details->>'sinMarcar')::timestamptz <= now() - make_interval(hours => cfg_int('plan_sinhecha_h')))
     and not (v.id = any($1::bigint[])) order by v.scheduled_at, v.id limit 50`;
export async function barrerVisitasSinDar(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("planesSinDar");
  await B.uno("vuelven", () => db().query(`update operations v set details = v.details - 'sinMarcar' - 'sinMarcarFin', updated_at = now()
      where v.kind = 'appointment' and v.status = 'confirmed' and (v.details ? 'sinMarcar' or v.details ? 'sinMarcarFin') and not negocio_se_fue(v.business_id)`));
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; numero: string }>(VISITAS_IDAS, [vistos])).rows, (x) => x.numero, (x) => visitaSinMarcar(x.id), { clave: (x) => x.id });
  // Lo que se devolvió y su aviso no llegó a salir (el proceso se cortó): se repite con su llave.
  await B.cada((await db().query<{ id: string; numero: string }>(`select o.id::text, o.number as numero from operations o where o.kind = 'appointment' and o.cancel_reason in ('ya_no_disponible', 'plan_no_dada') and o.cancel_reason = 'plan_no_dada' and o.cancelled_at > now() - interval '1 day'
      and o.cancelled_at < now() - interval '1 minute' and not exists (select 1 from notifications a where a.tpl = 'plan_visita_dev' and a.ref_kind = 'appointment' and a.ref_id = o.number) order by o.cancelled_at, o.id limit 200`)).rows, (x) => x.numero, (x) => avisarNoDada(x.id));
  B.fin();
}
/* El cobro que pagó esa visita, o null si nadie la pagó todavía. */
async function cobroDeVisita(c: PoolClient, id: string): Promise<{ pid: string; biz: string } | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  return (await c.query<{ pid: string; biz: string }>(
  `with s as (select s.id, s.operation_id as op, o.number as num, ci.timezone as tz, v.id as visita, v.business_id as biz, exists (select 1 from plan_months m where m.plan_id = s.id) as filas
                from operations v join operations o on o.number = v.details->>'plan' and o.kind = 'plan' join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = s.city_id where v.id = $1::bigint)
   select p.id::text as pid, s.biz from s join lateral (select k.dia, k.mes from ${VISITAS_DEL_PLAN} k where k.id = s.visita) d on true
     join lateral (select z.id from ${COBROS_DEL_PLAN} z where case when s.filas then z.desde = d.mes else z.desde <= d.dia end order by z.desde desc, z.id desc limit 1) p on true`, [id])).rows[0] ?? null;
}
const PLAN_DE_LA_VISITA = `with s as (select s.id, s.operation_id as op, o.number as num, ci.timezone as tz, v.id as visita
  from operations v join operations o on o.number = v.details->>'plan' and o.kind = 'plan' join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = s.city_id where v.id = $1::bigint)`;
/* S-111 · El cobro que pagó una visita YA DADA de un plan sin registro por mes (o de meses fijos), solo si es seguro: cae dentro del mes de ese cobro y es la única visita de su período.
   'ninguno': el plan no ha cobrado nunca. null: no se sabe. */
export async function cobroCiertoDeVisita(c: PoolClient, id: string): Promise<string | "ninguno" | null> {
  const p = await cobroDeVisita(c, id);
  const r = (await c.query<{ alguno: boolean; desde: string | null; otro: string | null }>(
    `${PLAN_DE_LA_VISITA} select exists (select 1 from ${COBROS_DEL_PLAN} z) as alguno, (select z.desde::text from ${COBROS_DEL_PLAN} z where z.id = $2::bigint) as desde,
                 (select min(z.desde)::text from ${COBROS_DEL_PLAN} z where z.desde > (select y.desde from ${COBROS_DEL_PLAN} y where y.id = $2::bigint)) as otro from s`, [id, p?.pid ?? null])).rows[0];
  if (!r) return null;
  if (!r.alguno) return "ninguno";
  if (!p || !r.desde) return null;
  // El mes de ese cobro acaba el mismo día del mes siguiente (o su último día), o antes si hubo otro cobro.
  const { finDePeriodo } = await import("./periodo-pro"), fin = new Date(finDePeriodo(Date.parse(`${r.desde}T12:00:00Z`), "month", "UTC", null)).toISOString().slice(0, 10), hasta = r.otro && r.otro < fin ? r.otro : fin;
  const x = (await c.query<{ esta: boolean; n: number }>(
    `${PLAN_DE_LA_VISITA} select coalesce(bool_or(k.id = s.visita), false) as esta, count(*) filter (where k.status in ('pending', 'confirmed', 'change_proposed', 'done') or k.contada)::int as n
            from s cross join lateral ${VISITAS_DEL_PLAN} k where k.dia >= $2::date and k.dia < $3::date and not k.repuesta`, [id, r.desde, hasta])).rows[0];
  return x?.esta && x.n === 1 ? p.pid : null;
}
/* Una visita: se avisa, se espera o se cierra. La llaman dos barridos a la vez sin problema: el candado y el estado releído dejan pasar a uno. */
export async function visitaSinMarcar(id: string): Promise<"nada" | "espera" | "devuelta" | "equipo"> {
  const r = await tx(async (c): Promise<{ que: "nada" | "espera" } | { que: "devuelta"; dev: string } | { que: "equipo"; x: DelCobro; detalle: Bi; nueva: boolean }> => {
    // Decidida: sale del barrido mientras el negocio siga ido.
    const fin = (como: "nada" | "equipo") => c.query(`update operations v set details = v.details || jsonb_build_object('sinMarcarFin', $2::text), updated_at = now() where v.id = $1::bigint and v.status = 'confirmed' and ${FIN_VISITA} < now() and negocio_se_fue(v.business_id)`, [id, como]);
    const equipo = async (x: DelCobro, numero: string) => {
      const detalle: Bi = {
        es: `La visita ${numero} del plan ${x.plan}, de un negocio que ya no da servicio, pasó hace días y no se cerró. No se devolvió sola (${money(x.monto)}): ${x.que === "disputa" ? "el cobro está en disputa" : x.que === "en_curso" ? "la visita empezó" : "no está claro qué visita pagó ese cobro"}. Decide si se devuelve.`,
        en: `Visit ${numero} of plan ${x.plan}, from a business that no longer gives service, passed days ago and was not closed. It was not refunded automatically (${money(x.monto)}): ${x.que === "disputa" ? "the charge is disputed" : x.que === "en_curso" ? "the visit was started" : "it is not clear which visit that charge paid for"}. Decide whether to refund it.` };
      const nueva = await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "refund_stuck", `plan-visita:${x.sub}:${x.pid}`, { monto: x.monto, negocio: x.biz, ciudad: x.city, detalle });
      await fin("equipo");
      return { que: "equipo" as const, x, detalle, nueva };
    };
    // El orden de todos (cancelar una cita, la tarjeta, el cobro del mes): las citas del negocio, la visita, el plan y al final el cobro. Al revés, dos a la vez se trababan.
    // El cobro se busca sin tomarlo, y con todo tomado se vuelve a leer: si mientras tanto cambió, lo mira la vuelta siguiente.
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from operations where id = $1::bigint`, [id]);
    await ponerAcceso(c, { sistema: "planes" });
    const p = await cobroDeVisita(c, id);
    if (!p) { await fin("nada"); return { que: "nada" }; }
    await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);
    await c.query(`select 1 from plan_subscriptions s join payments x on x.operation_id = s.operation_id where x.id = $1::bigint for update of s`, [p.pid]);
    await c.query(`select 1 from payments where id = $1::bigint for update`, [p.pid]);
    if ((await cobroDeVisita(c, id))?.pid !== p.pid) return { que: "nada" };
    const v = (await c.query<{ numero: string; empezo: boolean; avisada: boolean; vence: boolean }>(
      `select v.number as numero, coalesce(v.status_detail, '') <> '' as empezo, v.details ? 'sinMarcar' as avisada, coalesce((v.details->>'sinMarcar')::timestamptz, now()) <= now() - make_interval(hours => cfg_int('plan_sinhecha_h')) as vence
         from operations v where v.id = $1::bigint and v.status = 'confirmed' and coalesce(v.status_detail, '') <> 'ready' and ${FIN_VISITA} < now() and negocio_se_fue(v.business_id)`, [id])).rows[0];
    const x = v ? await visitaDelCobro(c, p.pid) : null;
    if (!v) return { que: "nada" };
    if (!x || x.que === "hecha" || x.que === "devuelto") { await fin("nada"); return { que: "nada" }; }
    if (x.equipo) { await fin("equipo"); return { que: "nada" }; } // su mes ya está en revisión, con su caso en Colas
    if (!v.avisada) {
      await c.query(`update operations set details = details || jsonb_build_object('sinMarcar', now()), updated_at = now() where id = $1::bigint`, [id]);
      return { que: "espera" };
    }
    if (!v.vence) return { que: "espera" };
    // Quien canceló el plan ya la dejó en manos del equipo: no se decide dos veces.
    if ((await c.query(`select 1 from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`plan-visita:${x.sub}`])).rowCount) { await fin("nada"); return { que: "nada" }; }
    if (v.empezo || x.que !== "duda" || x.vivas.length !== 1 || x.vivas[0] !== id) return equipo(x, v.numero);
    const a = await (await import("./cobros")).anotarDevolucionPago(c, { paymentId: x.pid, centavos: x.monto, por: "policy", actorId: null, motivo: `Plan ${x.plan}: nadie marcó hecha la visita ${v.numero}`, idem: llaveVisita(x), nadieMira: true, sinVisita: true });
    if (!a.ok) return equipo(x, v.numero);
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'plan_no_dada', details = details || jsonb_build_object('devCobro', $2::text), updated_at = now() where id = $1::bigint and status = 'confirmed'`, [id, x.pid]);
    // Con el negocio ido el plan está en pausa (si el barrido no llegó todavía, desde aquí). Ese período ya no está pagado: si el negocio vuelve, la próxima visita se cobra su día (nunca antes de mañana). Sin esto, una visita antes del próximo cobro saldría gratis.
    // Solo si es el último cobro: con uno posterior ya pagado, el próximo sigue en su fecha.
    await c.query(`update plan_subscriptions s set next_charge_on = case when $2::boolean then least(s.next_charge_on, (now() at time zone ci.timezone)::date + 1) else s.next_charge_on end, status = 'paused', pause_reason = case when s.status = 'active' then 'negocio' else s.pause_reason end, updated_at = now() from cities ci where ci.id = s.city_id and s.id = $1::bigint and s.status <> 'cancelled'`, [x.sub, x.ultimo]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'cancelled', 'system', $2::jsonb)`, [id, JSON.stringify({ es: "Nadie marcó hecha la visita: se cerró y lo pagado de ese mes vuelve al cliente", en: "Nobody marked the visit as done: it was closed and that month's payment goes back to the customer" })]);
    return { que: "devuelta", dev: a.id };
  });
  if (r.que === "devuelta") {
    await (await import("./cobros")).ejecutarDevolucionPago(r.dev, { nadieMira: true }).catch((e) => console.error(`[planes] la devolución de la visita ${id}: la retoma el barrido`, e));
    await avisarNoDada(id);
  } else if (r.que === "equipo") {
    if (r.nueva) await (await import("./dinero-alertas")).avisarAlEquipo("refund_stuck", { detalle: r.detalle, ciudad: r.x.city });
  } else if (r.que === "espera") await avisarSinMarcar(id);
  return r.que;
}
const datosVisita = async (id: string) => (await db().query<{ numero: string; biz: string; uid: string; negocio: string; dia: string; plan: string; plan_en: string; horas: number; pid: string | null; reciente: boolean; desde: string | null }>(
  `select v.number as numero, v.business_id as biz, v.user_id::text as uid, b.name as negocio, (v.scheduled_at at time zone ci.timezone)::date::text as dia, v.details#>>'{svc,es}' as plan, coalesce(nullif(v.details#>>'{svc,en}', ''), v.details#>>'{svc,es}') as plan_en,
          cfg_int('plan_sinhecha_h') as horas, v.details->>'devCobro' as pid, (v.details->>'sinMarcar')::timestamptz > now() - interval '1 hour' as reciente, (extract(epoch from (v.details->>'sinMarcar')::timestamptz) * 1000)::bigint::text as desde
     from operations v join businesses b on b.id = v.business_id join cities ci on ci.id = v.city_id where v.id = $1::bigint`, [id])).rows[0]!;
/* Al negocio, una vez por plazo, con el enlace a la visita para marcarla. La primera hora se repite con su llave, por si el proceso se cortó. */
async function avisarSinMarcar(id: string): Promise<void> {
  const d = await datosVisita(id);
  if (d.reciente) await (await import("./avisos")).avisarNegocio(d.biz, "biz_plan_sin_marcar", { cita: d.numero, plan: { es: d.plan, en: d.plan_en }, dia: diaBi(d.dia), horas: String(d.horas) }, { href: `/panel/${d.biz}/hoy?det=cita:${d.numero}`, ref: ["appointment", d.numero], unaVez: `plan_sin_marcar:${id}:${d.desde}` });
}
async function avisarNoDada(id: string): Promise<void> {
  const d = await datosVisita(id), av = await import("./avisos"), DC = await import("./devolucion-cancelar"), plan: Bi = { es: d.plan, en: d.plan_en };
  const s = d.pid ? (await db().query<{ sub: string }>(`select s.id::text as sub from plan_subscriptions s join operations v on v.details->>'plan' = (select number from operations where id = s.operation_id) where v.id = $1::bigint and s.user_id = v.user_id`, [id])).rows[0] : null;
  const dev = (s && d.pid ? await (await import("./cobros")).devDeLaLlave(d.pid, llaveVisita({ sub: s.sub, pid: d.pid })) : null) ?? { e: "en_camino" as const, monto: 0 };
  await av.avisar(d.uid, "plan_visita_dev", { negocio: d.negocio, plan, dia: diaBi(d.dia), dinero: DC.dineroAlCancelar(dev) }, { href: `/cita/${d.numero}`, ref: ["appointment", d.numero], unaVez: `plan_visita_dev:${id}` });
  await av.avisarNegocio(d.biz, "biz_plan_visita_dev", { cita: d.numero, plan, dia: diaBi(d.dia), dinero: soloCobros(DC.dineroAlNegocio(dev)) }, { href: `/panel/${d.biz}/hoy`, ref: ["appointment", d.numero], unaVez: `plan_visita_dev:${id}` });
}
/* Decisión DE · Los planes de quien pidió borrar su cuenta (todos, si no se dice quién): en pausa por la cuenta desde que lo pide, también los que ya estaban en pausa por otra razón. */
export async function pararPlanesDe(persona: string | null): Promise<void> {
  const L = (await db().query<{ id: string; numero: string }>(`select s.id::text, o.number as numero from users u join plan_subscriptions s on s.user_id = u.id join operations o on o.id = s.operation_id
      where u.delete_at is not null and u.purged_at is null and ($1::uuid is null or u.id = $1) and s.status <> 'cancelled' and s.pause_reason is distinct from 'cuenta' order by s.id limit 200`, [persona])).rows;
  await (await import("./barrido-uno")).cadaUno("planesDeBorrado", L, (x) => x.numero, async (x) => { const f = await frenarPlan(x.id); if (f && !("sigue" in f)) await planFrenado(x, f.visita, ENTORNO); });
}
type DevVisita = { pid: string; monto: number; biz: string; city: string; revisar: boolean; equipo: boolean; disputa: boolean; dev: string | null; idem: string; sub: string };
/* Ya cancelado: la devolución anotada sale a la pasarela (si no contesta, la termina el barrido; si dice que no, alerta) y el texto dice lo que pasó de verdad. */
async function devolverVisita(x: DevVisita, numero: string): Promise<Bi> {
  if (x.dev) {
    const cob = await import("./cobros");
    await cob.ejecutarDevolucionPago(x.dev, { nadieMira: true }).catch((e) => console.error(`[planes] la devolución de la visita del plan ${numero}: la retoma el barrido`, e));
    return (await import("./devolucion-cancelar")).dineroAlCancelar((await cob.devDeLaLlave(x.pid, x.idem)) ?? { e: "en_camino", monto: x.monto });
  }
  await (await import("./dinero-alertas")).alertar("refund_stuck", `plan-visita:${x.sub}`, { monto: x.monto, negocio: x.biz, ciudad: x.city, detalle: {
    es: `El cliente canceló el plan ${numero} de un negocio que ya no da servicio y su último cobro (${money(x.monto)}) no se devolvió solo: ${x.equipo ? "ese mes ya estaba en revisión del equipo y su visita sigue en pie" : x.disputa ? "el banco tiene una disputa de ese cobro: espera a que la cierre" : x.revisar ? "su visita ya pasó y nadie la marcó como hecha" : "no se pudo anotar la devolución"}. Decide si se devuelve.`,
    en: `The customer cancelled plan ${numero} of a business that no longer gives service and its last charge (${money(x.monto)}) was not refunded automatically: ${x.equipo ? "that month was already in the team's review and its visit still stands" : x.disputa ? "the bank has a dispute on that charge: wait for it to close" : x.revisar ? "its visit already passed and nobody marked it as done" : "the refund could not be recorded"}. Decide whether to refund it.` } });
  return { es: `El equipo de To'Latino revisa si te toca la devolución de ${money(x.monto)} de tu última visita pagada.`, en: `The To'Latino team is reviewing whether you are due a ${money(x.monto)} refund for your last paid visit.` };
}
/* 25 dic (dinero) · Lo que se le dice a la persona de TODO lo que pagó en un plan que se cancela, lo cancele ella o el equipo: qué pasa con el último cobro (`uno`, ya dicho), qué visitas pagadas
   ya recibió y lo que revisa el equipo. En un plan de meses fijos `uno` trae todos sus cobros. Sale de la base, después de escribirlo. «No se cobró nada» solo si de verdad nunca se cobró nada. No dice por qué se canceló. */
async function dineroDelPlan(numero: string, uno: { pid: string | null; texto: Bi } | null): Promise<Bi> {
  const x = await tx(async (c) => {
    await ponerAcceso(c, { sistema: "planes" });
    const P = (await c.query<{ pid: string; queda: number; fijo: boolean }>(`select p.id::text as pid, cobro_queda(p.id) as queda, exists (select 1 from plan_subscriptions s where s.operation_id = o.id and s.visit_months is not null) as fijo from payments p join operations o on o.id = p.operation_id where o.number = $1 and o.kind = 'plan' and p.kind = 'plan' and p.status in ('captured', 'partially_refunded', 'refunded') order by p.id`, [numero])).rows;
    let desde: string | null = null, quedan = 0, recibidas = 0, resto = 0;
    for (const p of P) {
      if (p.pid !== uno?.pid && Number(p.queda) <= 0) continue;
      if (p.fijo) { quedan++; continue; } // varios cobros pagan una visita: no se cuentan visitas; lo que vuelve y lo que se revisa ya viene en `uno`
      const v = await visitaDelCobro(c, p.pid);
      if (p.pid === uno?.pid) { desde = v?.desde ?? null; continue; }
      quedan++;
      if (v?.recibida) recibidas++; else resto += Number(p.queda);
    }
    // Solo lo que el equipo tiene abierto de otras visitas, y nunca más de lo que de verdad se pagó y no se recibió.
    const abierto = Number((await c.query<{ n: number }>(`select coalesce(sum(a.amount_cents), 0)::int as n from operations v join cities ci on ci.id = v.city_id join money_alerts a on a.kind = 'plan_visit_lost' and a.subject_id = 'visita:' || v.id::text
        where v.kind = 'appointment' and v.details->>'plan' = $1 and ($2::date is null or ${DIA_PLAN("v", "ci.timezone")} < $2::date)
          and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not like 'resuelta%'`, [numero, desde])).rows[0]?.n ?? 0);
    return { cobros: P.length, quedan, recibidas, otros: Math.min(abierto, resto) };
  });
  const T: Bi[] = [], n = x.recibidas, m = money(x.otros);
  if (uno) {
    T.push(uno.texto);
    if (n) T.push(n === 1 ? { es: "También pagaste una visita que ya recibiste.", en: "You also paid for one visit you already received." } : { es: `También pagaste ${n} visitas que ya recibiste.`, en: `You also paid for ${n} visits you already received.` });
    if (x.otros > 0) T.push({ es: `Los otros ${m} los estamos revisando y te avisamos.`, en: `We are reviewing the other ${m} and will let you know.` });
  } else if (!x.quedan) T.push((await import("./devolucion-cancelar")).dineroAlCancelar(x.cobros ? { e: "hecha", monto: 0 } : { e: "nada", monto: 0 }));
  else {
    if (n || !x.otros) T.push(!n ? { es: "No se te cobra nada más.", en: "You will not be charged anything else." }
      : x.quedan === 1 ? { es: "Ya recibiste la visita que pagaste y no se te cobra nada más.", en: "You already received the visit you paid for and you will not be charged anything else." }
      : n === x.quedan ? { es: `Ya recibiste las ${n} visitas que pagaste y no se te cobra nada más.`, en: `You already received the ${n} visits you paid for and you will not be charged anything else.` }
      : { es: `Ya recibiste ${n} de las ${x.quedan} visitas que pagaste y no se te cobra nada más.`, en: `You already received ${n} of the ${x.quedan} visits you paid for and you will not be charged anything else.` });
    if (x.otros > 0) T.push({ es: `${m} los estamos revisando y te avisamos.`, en: `We are reviewing ${m} and will let you know.` });
  }
  return { es: T.map((t) => t.es).join(" "), en: T.map((t) => t.en).join(" ") };
}
/* S-46 (decisión IY) · El equipo frenó el negocio por seguridad: el plan se cancela con sus visitas que no han salido, y lo último pagado que no se dio vuelve entero, con la
   misma cuenta y la misma llave que si lo cancela el cliente. Una visita en camino o empezada sigue: la mira el equipo. Lo que siguió (aviso, dinero) lo termina
   terminarPlanSeguridad, aquí o en el barrido. Con meses fijos vuelven todos los cobros cuya visita no se dio, no solo el último (A7: plan-botones › vaciarFijoSeguridad). Va antes que las citas sueltas (lib/frenar-negocio.ts). */
export async function previoPlanesSeguridad(negocio: string): Promise<number> {
  return tx(async (c) => {
    await ponerAcceso(c, { sistema: "planes" });
    let n = 0;
    for (const s of (await c.query<{ id: string; fijo: string | null }>(`select s.id::text, case when s.visit_months is not null then o.number end as fijo from plan_subscriptions s join operations o on o.id = s.operation_id where s.business_id = $1 and s.status <> 'cancelled' order by s.id limit 500`, [negocio])).rows) {
      if (s.fijo) { n += await (await import("./plan-botones")).previoFijoSeguridad(c, s.fijo); continue; }
      const v = await visitaSinDar(c, s.id, true);
      if (v && !v.revisar) n += v.monto;
    }
    return n;
  });
}
export async function cancelarPlanSeguridad(subId: string): Promise<boolean> {
  let alEquipo: { detalle: Bi; ciudad: string } | null = null;
  const op = await tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || s.business_id)) from plan_subscriptions s where s.id = $1::bigint`, [subId]);
    await ponerAcceso(c, { sistema: "planes" });
    // Con meses fijos, las visitas antes que el plan (el mismo orden que quien lo cancela).
    await c.query(`select 1 from operations v join plan_subscriptions s on s.id = $1::bigint and s.visit_months is not null join operations o on o.id = s.operation_id where v.kind = 'appointment' and v.details->>'plan' = o.number and v.user_id = s.user_id order by v.id for update of v`, [subId]);
    const s = (await c.query<{ op: string; numero: string; fijo: boolean; biz: string; city: string }>(
      `select o.id::text as op, o.number as numero, s.visit_months is not null as fijo, s.business_id as biz, s.city_id as city from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id
        where s.id = $1::bigint and s.status <> 'cancelled' and b.status in ('hidden', 'suspended', 'closed') and b.hidden_cause = 'seguridad' for update of s`, [subId])).rows[0];
    if (!s) return null;
    const fijo = s.fijo ? await (await import("./plan-botones")).vaciarFijoSeguridad(c, s.numero) : null;
    const v = fijo ? null : await visitaSinDar(c, subId), idem = v ? llaveVisita({ sub: subId, pid: v.pid }) : null;
    if (v && !v.revisar) {
      const a = await (await import("./cobros")).anotarDevolucionPago(c, { paymentId: v.pid, centavos: v.monto, por: "policy", actorId: null, motivo: `Plan ${s.numero} cancelado por To'Latino: la visita pagada no se dio`, idem: idem!, nadieMira: true, sinVisita: true });
      if (!a.ok) throw new Error(`la devolución del plan ${s.numero} no se pudo anotar: ${a.msg.es}`);
    }
    if (fijo?.equipo) {
      const detalle: Bi = { es: `El plan ${s.numero} se canceló al frenar el negocio por seguridad y ${money(fijo.equipo)} de lo pagado no se devolvió solo: no se sabe si su visita se dio, o el cobro está en disputa o con otra devolución. Decide si se devuelve.`,
        en: `Plan ${s.numero} was cancelled when the business was stopped for safety and ${money(fijo.equipo)} of what was paid was not refunded automatically: it is not known whether its visit was done, or the charge is in dispute or has another refund. Decide whether to refund it.` };
      if (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "refund_stuck", `plan-visita:${subId}`, { monto: fijo.equipo, negocio: s.biz, ciudad: s.city, detalle })) alEquipo = { detalle, ciudad: s.city };
    }
    await c.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null, retry_on = null, updated_at = now() where id = $1::bigint`, [subId]);
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'cierre_equipo', details = coalesce(details, '{}'::jsonb) || $2::jsonb, updated_at = now() where id = $1::bigint`,
      [s.op, JSON.stringify({ segSub: subId, segPid: v?.pid ?? null, segRevisar: !!v?.revisar, segMonto: v?.monto ?? 0, ...(fijo ? { segCobros: fijo.cobros, segEquipo: fijo.equipo } : {}) })]);
    const deOtroMes = await repuestasPagadas(c, s.numero); // antes de quitarlas
    // Las visitas van con el plan: un solo aviso, el del plan.
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'cierre_equipo', details = details || jsonb_build_object('segAt', now()), updated_at = now()
      where kind = 'appointment' and details->>'plan' = $1 and status in ('confirmed', 'pending', 'change_proposed') and coalesce(status_detail, '') = '' and (status <> 'confirmed' or scheduled_at > now())`, [s.numero]);
    await soltarRepuestas(c, s.numero, false);
    // Las que reponían a una pagada de otro mes que el que vuelve: ese cobro no se devuelve solo; una alerta por visita para el equipo de dinero, como si cancela el cliente. Con meses fijos ya las contó su cuenta.
    if (!fijo && deOtroMes.length) for (const w of (await c.query<{ id: string; num: string; cents: number; neg: string; biz: string; city: string }>(`select o.id::text, o.number as num, x.price_cents as cents, b.name as neg, x.business_id as biz, x.city_id as city from operations o join plan_subscriptions x on x.id = $3::bigint join businesses b on b.id = x.business_id
        where o.kind = 'appointment' and o.number = any($1::text[]) and o.status = 'cancelled' and ($2::date is null or (o.details->>'reponeDe')::date < $2::date)`, [deOtroMes, v?.desde ?? null, subId])).rows)
      await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "plan_visit_lost", `visita:${w.id}`, { monto: w.cents, negocio: w.biz, ciudad: w.city, detalle: visitaPerdida(s.numero, w.neg, w.num) });
    // KG + JP · Con registro por mes puede haber más de un mes pagado sin dar (uno movido, uno que pasó): los demás que se quedaron sin visita, también al equipo, una vez cada uno.
    // HOG-6 · Y sin registro, la pagada que la persona había quitado antes, como si cancela el cliente.
    for (const w of (await c.query<{ id: string; num: string; cents: number; neg: string; biz: string; city: string }>(`select x.op::text as id, x.numero as num, s.price_cents as cents, b.name as neg, s.business_id as biz, s.city_id as city
        from plan_subscriptions s join businesses b on b.id = s.business_id cross join lateral plan_pagadas_sin_visita(s.id) x where s.id = $1::bigint and ($2::boolean or exists (select 1 from plan_months m where m.plan_id = s.id))`, [subId, !v])).rows)
      await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "plan_visit_lost", `visita:${w.id}`, { monto: w.cents, negocio: w.biz, ciudad: w.city, detalle: visitaPerdida(s.numero, w.neg, w.num) });
    return s.op;
  });
  if (!op) return false;
  const al = alEquipo as { detalle: Bi; ciudad: string } | null;
  if (al) await (await import("./dinero-alertas")).avisarAlEquipo("refund_stuck", al).catch((e) => console.error(`[planes] plan cancelado por el equipo ${op}: la alerta quedó anotada y su aviso no salió`, e));
  await terminarPlanSeguridad(op).catch((e) => console.error(`[planes] plan cancelado por el equipo ${op}: lo termina el barrido`, e));
  return true;
}
export async function terminarPlanSeguridad(op: string): Promise<void> {
  const x = (await db().query<{ numero: string; uid: string; biz: string; city: string; negocio: string; salud: boolean; sub: string; pid: string | null; revisar: boolean; monto: number; vueltas: number; cobros: { pago: string; monto: number }[] | null; equipo: number }>(
    `select o.number as numero, o.user_id::text as uid, o.business_id as biz, o.city_id as city, b.name as negocio, b.category_id = 'NEG-SALUD' as salud, o.details->>'segSub' as sub, o.details->>'segPid' as pid, coalesce((o.details->>'segRevisar')::boolean, false) as revisar, coalesce((o.details->>'segMonto')::int, 0) as monto, coalesce((o.details->>'segN')::int, 0) as vueltas, o.details->'segCobros' as cobros, coalesce((o.details->>'segEquipo')::int, 0) as equipo
       from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.kind = 'plan' and o.cancel_reason = 'cierre_equipo' and not (o.details ? 'segAt')`, [op])).rows[0];
  if (!x) return;
  const cob = await import("./cobros"), DC = await import("./devolucion-cancelar"), CF = await import("./cobro-fuera"), FN = await import("./frenar-negocio");
  // El cobro del mes que iba en camino se cierra: no puede entrar después.
  const a = await CF.enCamino("plan", x.sub);
  if (a) await terminarCobroPlan(a);
  let ultimo: { pid: string | null; texto: Bi } | null = null, falta = false; // lo que pasa con el último cobro; lo demás lo suma dineroDelPlan
  // S-117 · El cobro que llegó con el plan ya cancelado: vuelve solo (cobroTrasCancelar) o lo mira el equipo; nunca «No se cobró nada».
  const tarde = x.pid ? null : (await qAcceso<{ pid: string; monto: number }>({ sistema: "planes" }, `select p.id::text as pid, p.amount_cents as monto from payments p join operations o on o.id = p.operation_id where o.id = $1::bigint and p.kind = 'plan' and p.captured_at >= o.cancelled_at order by p.id desc limit 1`, [op])).rows[0];
  if (tarde) {
    const d = await cob.devDeLaLlave(tarde.pid, llaveVisita({ sub: x.sub, pid: tarde.pid }));
    // Sin devolución y con su visita ya hecha, ese cobro se queda y nadie lo está revisando: no se dice que sí.
    const hecha = !d && (await tx((c) => visitaDelCobro(c, tarde.pid)))?.que === "hecha";
    ultimo = { pid: tarde.pid, texto: d ? DC.dineroAlCancelar(d) : hecha ? { es: `Tu último cobro (${money(tarde.monto)}) es de la visita que ya recibiste.`, en: `Your last charge (${money(tarde.monto)}) is for the visit you already received.` } : { es: `El equipo de To'Latino revisa si te toca la devolución de ${money(tarde.monto)} de tu último cobro.`, en: `The To'Latino team is reviewing whether you are due a ${money(tarde.monto)} refund for your last charge.` } };
  }
  if (x.pid && x.revisar) {
    await (await import("./dinero-alertas")).alertar("refund_stuck", `plan-visita:${x.sub}`, { monto: x.monto, negocio: x.biz, ciudad: x.city, detalle: {
      es: `El plan ${x.numero} se canceló al frenar el negocio por seguridad y su último cobro (${money(x.monto)}) no se devolvió solo: su visita ya pasó y nadie la marcó como hecha. Decide si se devuelve.`,
      en: `Plan ${x.numero} was cancelled when the business was stopped for safety and its last charge (${money(x.monto)}) was not refunded automatically: its visit already passed and nobody marked it as done. Decide whether to refund it.` } });
    ultimo = { pid: x.pid, texto: { es: `El equipo de To'Latino revisa si te toca la devolución de ${money(x.monto)} de tu última visita pagada.`, en: `The To'Latino team is reviewing whether you are due a ${money(x.monto)} refund for your last paid visit.` } };
  } else {
    // Uno o varios cobros (meses fijos): cada uno con su llave. Si se corta a medias, el barrido vuelve aquí y sigue con los que faltan.
    const D: Array<import("./devolucion-cancelar").DevCancelar> = [];
    for (const y of x.cobros ?? (x.pid ? [{ pago: x.pid, monto: x.monto }] : [])) {
      const idem = llaveVisita({ sub: x.sub, pid: y.pago });
      let cerrado = false;
      const d = (await qAcceso<{ id: string }>({ sistema: "planes" }, `select id::text from refunds where payment_id = $1::bigint and idem_key = $2 and status = 'pending'`, [y.pago, idem])).rows[0];
      if (d) await cob.ejecutarDevolucionPago(d.id, { nadieMira: true }).catch((e) => console.error(`[planes] la devolución de la visita del plan ${x.numero}: la retoma el barrido`, e));
      if ((await FN.pasoDevolucion(y.pago, idem)) === "repite") {
        const a = await tx(async (c) => { await ponerAcceso(c, { sistema: "planes" }); return cob.anotarDevolucionPago(c, { paymentId: y.pago, centavos: y.monto, por: "policy", actorId: null, motivo: `Plan ${x.numero} cancelado por To'Latino: la visita pagada no se dio`, idem, nadieMira: true }); });
        if (a.ok) await cob.ejecutarDevolucionPago(a.id, { nadieMira: true }).catch((e) => console.error(`[planes] la devolución de la visita del plan ${x.numero}: la retoma el barrido`, e));
        else {
          // Ya no se puede pedir: la devolvió una persona, o el banco tiene el cobro en disputa. No se insiste; si no es ninguna de las dos, lo mira el equipo.
          cerrado = true;
          const listo = (await qAcceso({ sistema: "planes" }, `select 1 from payments p where p.id = $1::bigint and (p.refunded_cents >= case when $3::boolean then p.amount_cents else least($2::int, p.amount_cents) end or exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted')))`, [y.pago, y.monto, !!x.cobros])).rowCount;
          if (!listo) await (await import("./dinero-alertas")).alertar("refund_stuck", x.cobros ? `plan-visita:${x.sub}:${y.pago}` : `plan-visita:${x.sub}`, { monto: y.monto, negocio: x.biz, ciudad: x.city, detalle: {
            es: `La devolución de ${x.cobros ? "un cobro" : "la última visita"} del plan ${x.numero} (${money(y.monto)}) no se pudo pedir otra vez: ${a.msg.es} Decide si se devuelve.`, en: `The refund for ${x.cobros ? "a charge" : "the last visit"} of plan ${x.numero} (${money(y.monto)}) could not be requested again: ${a.msg.en} Decide whether to refund it.` } });
        }
      }
      // Con la devolución en camino, o con otro intento por delante, no está terminado: el barrido lo vuelve a mirar.
      if (!cerrado && (await FN.pasoDevolucion(y.pago, idem)) !== "fin") falta = true;
      D.push((await cob.devDeLaLlave(y.pago, idem)) ?? { e: "en_camino", monto: y.monto });
    }
    // Un total por cómo quedó cada uno: lo que salió, lo que va en camino, lo que no salió y lo que revisa el equipo.
    const T = (["hecha", "en_camino", "fallida"] as const).map((e) => ({ e, monto: D.reduce((n, y) => n + (y.e === e ? y.monto : 0), 0) })).filter((y) => y.monto > 0).map(DC.dineroAlCancelar);
    if (x.equipo) T.push((await import("./plan-botones")).loRevisa(x.equipo));
    if (T.length && x.cobros && ultimo) T.push(ultimo.texto); // meses fijos: además, el cobro que llegó tarde
    if (T.length) ultimo = { pid: x.pid, texto: { es: T.map((y) => y.es).join(" "), en: T.map((y) => y.en).join(" ") } };
  }
  const dinero = await dineroDelPlan(x.numero, ultimo);
  const q = await (await import("./avisos")).avisar(x.uid, x.salud ? "sal_seg_cx" : "seg_cx", x.salud ? {} : { negocio: x.negocio, cosa: { es: "Plan", en: "Plan" }, numero: x.numero, dinero }, { href: `/plan/${x.numero}`, ref: ["plan", x.numero], unaVez: `seg:${op}` });
  if (q === false && x.vueltas < 60) throw new Error("el aviso no quedó");
  if (falta) return;
  await db().query(`update operations set details = details || jsonb_build_object('segAt', now()), updated_at = now() where id = $1::bigint and not (details ? 'segAt')`, [op]);
}
export async function planCliente(userId: string, numero: string, que: "saltar" | "pausar" | "reanudar" | "cancelar" | "tarjeta", pm?: string, soloTarjeta = false): Promise<Res<{ dinero?: Bi; dicho?: Bi }>> {
  if (!NUM.test(numero)) return no("Ese plan no existe.", "That plan does not exist.");
  if (que !== "cancelar") await barrerPlanes({ numero }); // Seguridad · S-117 · quien cancela no pasa antes por el cobro del mes
  let aviso: { tpl: string; v: Record<string, string | Bi>; biz: string; que: Bi; cl: string | null; plan: Bi } | null = null, visita: DevVisita | null = null, dinero: Bi | null = null, dicho: Bi | null = null, perd: Perdonada[] = [], ciudad = "";
  const perdidas: Bi[] = [], trabadas: Bi[] = [], devs: string[] = [];
  const r = await tx(async (c): Promise<Res> => {
    // El candado de las citas del negocio, antes que el plan: el mismo orden que quien cancela una visita y la repone (la cita y después el plan).
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || o.business_id)) from operations o where o.number = $1 and o.user_id = $2`, [numero, userId]);
    if (que === "cancelar") await c.query(`select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = $1 and v.user_id = $2 order by v.id for update`, [numero, userId]); // las visitas, antes que el plan
    const s0 = (await c.query<{ id: string; st: string; next: string | null; charge: string | null; dow: number; nth: number; meses: number[] | null; day: number; biz: string; city: string; plan: string; plan_en: string; cl: string | null; espera: boolean; parado: boolean; razon: string | null; filas: boolean; fallos: number; precio: number }>(
      `select s.id::text, s.price_cents as precio, s.fail_count::int as fallos, s.status as st, s.next_visit_on::text as next, s.next_charge_on::text as charge, exists (select 1 from plan_months m where m.plan_id = s.id) as filas, s.dow, s.nth, s.visit_months as meses, s.charge_day as day, s.business_id as biz, s.city_id as city,
              s.status = 'paused' and s.account_wait_at is not null as espera, s.status = 'paused' and s.pause_reason is not null as parado, s.pause_reason as razon, o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en, nullif(u.first_name, '') as cl
         from plan_subscriptions s join operations o on o.id = s.operation_id join users u on u.id = s.user_id where s.user_id = $1 and o.number = $2 for update of s`, [userId, numero])).rows[0];
    if (!s0) return no("Ese plan no existe.", "That plan does not exist.");
    const s = { ...s0, plan: { es: s0.plan, en: s0.plan_en } as Bi };
    const hoy = await hoyDe(c, s.city);
    ciudad = s.city;
    // Saltar, pausar o cancelar no quita la que repone a una visita ya pagada; sí la de un mes que no se cobró. Con el negocio ido y el cobro devuelto (visitaSinDar), se quitan todas menos las de un mes en revisión.
    const quitarProxima = async (todas = false) => c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'plan' where kind = 'appointment' and details->>'plan' = $1 and status in ('confirmed', 'pending') and coalesce(status_detail, '') = '' and scheduled_at > now() and number <> all($2::text[])`, [numero, todas ? await enRevisionPorVenir(c, numero) : [...await repuestasPagadas(c, numero), ...await pagadasPorVenir(c, numero)]]).then(() => soltarRepuestas(c, numero, false));
    if (que === "tarjeta") {
      if (!pm || !/^pm_[A-Za-z0-9_]{3,200}$/.test(pm)) return no("Elige la tarjeta.", "Choose the card.", { tarjeta: true });
      const tv = await tarjetaParaCobrar(userId, pm);
      if (!tv.ok) return no(tv.mensaje.es, tv.mensaje.en);
      // Seguridad · S-02 (0466) · tarjeta_viva pregunta por la persona: la transacción la declara si aún no declara a nadie (nunca cambia otra declaración).
      if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId });
      if (!(await c.query<{ v: boolean }>(`select tarjeta_viva($1::uuid, $2) as v`, [userId, pm])).rows[0]?.v && pasarela.modo() !== "simulador") return no("Esa tarjeta no es tuya.", "That card is not yours.", { tarjeta: true });
      // 29 nov (LAUNCH 9q, revisión de 0243: «el plan del Hogar no bloquea el cambio de tarjeta con una verificación pendiente»; decisión de dinero, como la
      // renta desde 0241) · Mientras el cobro del mes espera al banco del cliente o va en camino, la tarjeta no se cambia (la pantalla ya esconde el botón
      // mientras espera al banco; el servidor decide): ese cobro va con la tarjeta de su intención (la confirmación del banco, el reintento con su llave) y
      // el mes saldría pagado con la anterior y la nueva anotada; y una verificación que nace justo después del cambio sería de la tarjeta vieja. Con el plan
      // tomado (arriba, for update) y después el candado de los cobros del plan (el de cobro-fuera › anotarCobro, que lee la tarjeta del plan bajo él): una
      // intención nueva y el cambio no se cruzan, y el orden (plan, candado) es el de la renta (rentaCliente › tarjeta). Guardián tresDSecureEnTodos.
      await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [s.id]);
      const ya = (await c.query<{ banco: boolean; camino: boolean; lento: boolean; revisa: boolean }>(
        `select exists (select 1 from payment_actions pa where pa.operation_id = s.operation_id and pa.kind = 'plan' and pa.status = 'pendiente' and pa.expires_at > now()) as banco,
                coalesce(bool_or(q.id is not null), false) as camino, coalesce(bool_or(q.created_at < now() - make_interval(mins => $2::int)), false) as lento,
                coalesce(bool_or(q.created_at <= now() - make_interval(hours => $3::int) or exists (select 1 from money_alerts m where m.kind = 'offsession_stuck' and m.subject_id = q.idem_key)), false) as revisa
           from plan_subscriptions s left join offsession_charges q on q.kind = 'plan' and q.ref_id = s.id::text and q.status = 'pending' where s.id = $1::bigint group by s.id, s.operation_id`,
        [s.id, PLAN_CAMINO_GRACIA_MIN, (await import("./cobros")).HORAS_LLAVE_STRIPE])).rows[0]!;
      if (ya.banco) return no(PLAN_BANCO.es, PLAN_BANCO.en);
      if (ya.camino) { const m = ya.revisa ? PLAN_CAMINO_REVISA : ya.lento ? PLAN_CAMINO_LENTO : PLAN_CAMINO; return no(m.es, m.en); }
      const fj = await fijarTarjeta(c, userId, pm); // POR-2 · tomada hasta guardar el cambio
      if (!fj.ok) return no(fj.mensaje.es, fj.mensaje.en, { tarjeta: true });
      // POR-2 · Desde «Quitar» (usar otra en su lugar) solo cambia la tarjeta: ni reanuda ni cobra hoy.
      if (soloTarjeta) { await c.query(`update plan_subscriptions set payment_method = $2, updated_at = now() where id = $1::bigint and status <> 'cancelled'`, [s.id, pm]); return { ok: true }; }
      // Cambiar la tarjeta reanuda un plan pausado por el banco y reintenta hoy. 29 nov (0249) · No el que espera la cuenta de cobro del negocio (no es su
      // tarjeta: sigue solo cuando el negocio la conecta).
      // Decisión DE · Ni el que se paró porque una de las partes se fue: ahí solo cambia la tarjeta.
      if (s.parado) { await c.query(`update plan_subscriptions set payment_method = $2, updated_at = now() where id = $1::bigint`, [s.id, pm]); return { ok: true }; }
      await c.query(`update plan_subscriptions set payment_method = $2, retry_on = null, fail_count = 0, status = case when status = 'paused' and paused_until is null and account_wait_at is null then 'active' else status end, updated_at = now() where id = $1::bigint`, [s.id, pm]);
      return { ok: true };
    }
    if (que === "cancelar") {
      if (s.st === "cancelled") return no("Este plan ya está cancelado.", "This plan is already cancelled.");
      // KG + JP, pieza 5 (caso 7) · Con registro por mes: cada mes pagado sin dar vuelve entero, una devolución por pago; lo dado y sin pagar sigue abierto y se cobra; tarde o en camino sigue en pie.
      if (s.filas) {
        if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
        const x = await (await import("./plan-botones")).vaciarPlan(c, userId, numero);
        devs.push(...x.devs);
        await c.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), updated_at = now() where id = $1::bigint`, [s.id]);
        await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = $1`, [numero]);
        await soltarRepuestas(c, numero, false);
        await c.query(`update operations set details = details || '{"repuestaVuelve": false}'::jsonb where kind = 'appointment' and details->>'plan' = $1 and details->>'repuestaVuelve' = 'true'`, [numero]);
        await mesesAlDia(c, { id: s.id, numero }, ENTORNO);
        // El mes de una visita dada con tres «no» del banco ya no se intenta más: a revisión, con su alerta.
        if (s.fallos >= 3) { const d = await mesSinCobrar(c, s.id); if (d) perd.push(d); }
        if (x.dudas.length) { const m = x.dudas.map((d) => d.slice(0, 7)).join(", "), detalle: Bi = { es: `El cliente canceló el plan ${numero} y su negocio ya no está. Hay un pago en revisión (${m}): decide si se devuelve.`, en: `The customer cancelled plan ${numero} and its business is gone. There is a payment in review (${m}): decide whether to refund it.` };
          if (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "refund_stuck", `plan-visita:${s.id}`, { monto: s.precio * x.dudas.length, negocio: s.biz, ciudad: s.city, detalle })) trabadas.push(detalle); }
        for (const t of x.trabados) { const detalle: Bi = { es: `El cliente canceló el plan ${numero} y lo pagado de ${t.mes.slice(0, 7)} (${money(t.monto)}) no se pudo devolver solo: su visita sigue en pie. Decide si se devuelve.`, en: `The customer cancelled plan ${numero} and what was paid for ${t.mes.slice(0, 7)} (${money(t.monto)}) could not be refunded automatically: its visit still stands. Decide whether to refund it.` };
          if (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "refund_stuck", `plan-visita:${s.id}:${t.mes}`, { monto: t.monto, negocio: s.biz, ciudad: s.city, detalle })) trabadas.push(detalle); }
        if (x.total) dinero = { es: `Te devolvemos ${money(x.total)} a tu tarjeta.`, en: `We refund ${money(x.total)} to your card.` };
        aviso = { tpl: "plan_cancelado", v: { plan: s.plan }, biz: s.biz, que: { es: "canceló el plan", en: "canceled the plan" }, cl: s.cl, plan: s.plan };
        return { ok: true };
      }
      // Decisión DE · La visita pagada que no se dio vuelve entera, una vez (su llave): se anota en esta misma transacción, con el cobro tomado antes que las citas.
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
      perd = await perdonadas(c, s.id, addD(hoy, 1)); // lo que se debía hasta hoy, antes de anular el próximo cobro
      // Meses fijos: vuelve cada cobro cuya visita no se dio, esté o no el negocio (plan-botones › vaciarFijo).
      const fijo = s.meses?.length ? await (await import("./plan-botones")).vaciarFijo(c, userId, numero) : null;
      if (fijo) {
        devs.push(...fijo.devs); dinero = fijo.dinero;
        if (!fijo.dinero) dicho = fijo.sigue && { es: `Plan cancelado. ${fijo.sigue.es}`, en: `Plan cancelled. ${fijo.sigue.en}` };
        if (fijo.equipo) { const detalle: Bi = { es: `El cliente canceló el plan ${numero} y ${money(fijo.equipo)} de lo que había pagado no se devolvió solo: una visita pasó sin que nadie la marcara, o el cobro tiene una disputa u otra devolución en camino. Decide si se devuelve.`, en: `The customer cancelled plan ${numero} and ${money(fijo.equipo)} of what they had paid was not refunded automatically: a visit passed and nobody marked it, or the charge has a dispute or another refund on its way. Decide whether to refund it.` };
          if (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "refund_stuck", `plan-visita:${s.id}`, { monto: fijo.equipo, negocio: s.biz, ciudad: s.city, detalle })) trabadas.push(detalle); }
        perd.push(...await perdonadas(c, s.id, addD(hoy, 1), undefined, true));
        await c.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null, retry_on = null, updated_at = now() where id = $1::bigint`, [s.id]);
        await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = $1`, [numero]);
        await c.query(`update operations set details = details || '{"repuestaVuelve": false}'::jsonb where kind = 'appointment' and details->>'plan' = $1 and details->>'repuestaVuelve' = 'true'`, [numero]);
        aviso = { tpl: "plan_cancelado", v: { plan: s.plan }, biz: s.biz, que: { es: "canceló el plan", en: "canceled the plan" }, cl: s.cl, plan: s.plan };
        return { ok: true };
      }
      const sd = await visitaSinDar(c, s.id);
      const deOtroMes = sd ? await repuestasPagadas(c, numero) : [];
      if (sd) {
        const idem = llaveVisita({ sub: s.id, pid: sd.pid });
        const an = sd.revisar ? null : await (await import("./cobros")).anotarDevolucionPago(c, { paymentId: sd.pid, centavos: sd.monto, por: "policy", actorId: userId, motivo: `Plan ${numero} cancelado: la visita pagada no se dio`, idem, nadieMira: true, sinVisita: true });
        visita = { ...sd, idem, sub: s.id, dev: an?.ok ? an.id : null };
      }
      await c.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null, retry_on = null, updated_at = now() where id = $1::bigint`, [s.id]);
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = $1`, [numero]);
      await quitarProxima(!!sd);
      await c.query(`update operations set details = details || '{"repuestaVuelve": false}'::jsonb where kind = 'appointment' and details->>'plan' = $1 and details->>'repuestaVuelve' = 'true'`, [numero]); // cancelado: ya no vuelve ninguna
      // Las que reponían a una pagada de un mes ANTERIOR al que vuelve: ese cobro no se devuelve solo; una alerta por visita para el equipo de dinero.
      if (sd && deOtroMes.length) for (const w of (await c.query<{ id: string; num: string; cents: number; neg: string }>(`select o.id::text, o.number as num, s.price_cents as cents, b.name as neg from operations o join plan_subscriptions s on s.id = $3::bigint join businesses b on b.id = s.business_id join cities ci on ci.id = s.city_id
          where o.kind = 'appointment' and o.number = any($1::text[]) and o.status = 'cancelled' and coalesce((select m.payment_id <> $4::bigint from plan_months m where m.plan_id = s.id and m.state = 'paid'
                 and m.month = plan_mes_de_visita(o.details, o.scheduled_at, ci.timezone)), (o.details->>'reponeDe')::date < $2::date)`, [deOtroMes, sd.desde, s.id, sd.pid])).rows)
        if (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "plan_visit_lost", `visita:${w.id}`, { monto: w.cents, negocio: s.biz, ciudad: s.city, detalle: visitaPerdida(numero, w.neg, w.num) })) perdidas.push(visitaPerdida(numero, w.neg, w.num));
      // HOG-6 · Una pagada que la persona había quitado antes (al saltar o pausar, hasta el 24 dic) se quedaba sin visita y sin devolución: decide el equipo de dinero (0839).
      if (!sd) for (const w of (await c.query<{ id: string; num: string; cents: number; neg: string }>(`select x.op::text as id, x.numero as num, s.price_cents as cents, b.name as neg from plan_subscriptions s join businesses b on b.id = s.business_id cross join lateral plan_pagadas_sin_visita(s.id) x where s.id = $1::bigint`, [s.id])).rows)
        if (await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "plan_visit_lost", `visita:${w.id}`, { monto: w.cents, negocio: s.biz, ciudad: s.city, detalle: visitaPerdida(numero, w.neg, w.num) })) perdidas.push(visitaPerdida(numero, w.neg, w.num));
      aviso = { tpl: "plan_cancelado", v: { plan: s.plan }, biz: s.biz, que: { es: "canceló el plan", en: "canceled the plan" }, cl: s.cl, plan: s.plan };
      return { ok: true };
    }
    if (que === "reanudar") {
      if (s.st !== "paused") return no("Este plan no está en pausa.", "This plan is not paused.");
      // 29 nov (0249) · El que espera la cuenta de cobro del negocio no se reanuda a mano: sigue solo cuando el negocio la conecta (siguePorCuenta).
      if (s.espera) return no(PLAN_ESPERA_REANUDAR.es, PLAN_ESPERA_REANUDAR.en);
      const pn = await puedeCobrarNuevo({ negocio: s.biz, persona: userId }, c); // Decisión DE · la razón de la pausa se borra sola al reanudar
      if (!pn.ok) return { ok: false, msg: pn.parte === "negocio" ? PLAN_PARADO.negocio : textoParte("persona", "cliente") };
      if (s.razon === "servicio") return { ok: false, msg: PLAN_PARADO.servicio };
      if (s.razon === "cuenta") await pararSinMarcar(c, s.id); // plan-parada: pidió borrar su cuenta y volvió. La pausa de un mes que pidió ella no entra: la empezada se cobra (S-110)
      // HOG-6 · El mes de una visita pagada que sigue en pie ya tiene la suya: el plan sigue en el siguiente. Y en un plan de cada mes, el mes que vuelve se cobra con su visita si no estaba cobrado.
      const enPie = new Set((await pagadasEnPie(c, numero)).map((v) => v.dia.slice(0, 7))), cobrados = s.meses?.length ? null : await mesesCobrados(c, numero);
      let next = siguienteVisita(hoy, s.dow, s.nth, s.meses);
      while (enPie.has(next.slice(0, 7))) next = siguienteVisita(next, s.dow, s.nth, s.meses);
      if (s.filas) next = await (await import("./plan-botones")).proximaAlVolver(c, numero); // KG + JP (caso 11) · el primer mes que todavía puede tener su visita: ninguno de atrás vuelve
      perd = await perdonadas(c, s.id, next);
      await c.query(`update plan_subscriptions set status = 'active', paused_until = null, next_visit_on = $2::date, next_charge_on = case when $3 then $2::date else greatest(coalesce(next_charge_on, $2::date), $2::date) end, retry_on = null, fail_count = 0, updated_at = now() where id = $1::bigint`, [s.id, next, !!cobrados && !cobrados.has(next.slice(0, 7))]);
      aviso = { tpl: "", v: {}, biz: s.biz, que: { es: "reanudó el plan", en: "resumed the plan" }, cl: s.cl, plan: s.plan };
      return { ok: true };
    }
    // Saltar la próxima / pausar un mes: no hay visita ni cobro ese mes.
    if (s.st !== "active" || !s.next) return no("Este plan no está activo.", "This plan is not active.");
    // KG + JP, pieza 5 (caso 8) · Con registro por mes: sobre la visita por venir más próxima. S-110: la dada, empezada o contada no se toca y su mes se cobra.
    if (s.filas) {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
      const x = await (await import("./plan-botones")).saltarOPausar(c, userId, numero, que);
      if (!x.ok) return x;
      dicho = x.dicho;
      aviso = { ...(x.pasoA ? { tpl: "plan_pago_pasa", v: { plan: s.plan, dia: diaLargo(x.pasoA) } } : que === "pausar" ? { tpl: "plan_pausa", v: { plan: s.plan, dia: diaBi(x.vuelve!) } } : { tpl: "", v: {} }), biz: s.biz, que: x.que, cl: s.cl, plan: s.plan };
      return { ok: true };
    }
    // 23 dic (dinero, provisional) · Con meses fijos la próxima visita puede quedar a medio año: «Pausar un mes» no se acepta.
    if (que === "saltar" && s.meses?.length) { const { FIJA_NO_SALTA: f } = await import("./plan-botones"); return no(f.es, f.en); }
    if (que === "pausar" && s.meses?.length) return no(PLAN_FIJO_SIN_PAUSA.es, PLAN_FIJO_SIN_PAUSA.en);
    // HOG-6 (24 dic) · Si la próxima ya está pagada, sigue en pie: lo que se salta o se pausa es el mes siguiente.
    const suya = (await pagadasEnPie(c, numero)).find((v) => v.dia.slice(0, 7) === s.next!.slice(0, 7))?.fecha ?? null, salta = suya ? visitaOtroMes(s.next, s.dow, s.nth, s.meses) : s.next;
    const next = siguienteVisita(salta, s.dow, s.nth, s.meses), charge0 = s.charge && s.charge <= mesSiguiente(s.next, 28) ? mesSiguiente(s.charge, s.day) : s.charge;
    const charge = charge0 ? primerCobro(charge0, s.day, addD(hoy, 1)) : charge0;
    // 23 dic · El plan vuelve con su próxima visita o con su cobro, lo que llegue antes: el mes de la visita que sí se da se cobra en su día.
    const vuelve = charge && charge < next ? charge : next;
    await quitarProxima();
    if (charge) perd = await perdonadas(c, s.id, charge); // el mes que se salta pudo tener su visita y su cobro fallado
    await c.query(`update plan_subscriptions set next_visit_on = $2::date, next_charge_on = $3::date, status = case when $4 then 'paused' else status end, paused_until = case when $4 then $5::date end, updated_at = now() where id = $1::bigint`,
      [s.id, next, charge, que === "pausar", vuelve]);
    if (suya) dicho = que === "pausar"
      ? { es: `Tu visita del ${diaLargo(suya).es} ya está pagada y sigue en pie. Después, el plan vuelve el ${diaLargo(next).es}`, en: `Your visit on ${diaLargo(suya).en} is already paid for and still stands. After that, the plan resumes on ${diaLargo(next).en}` }
      : { es: `Tu visita del ${diaLargo(suya).es} ya está pagada y sigue en pie. Se salta la del ${diaLargo(salta).es} y ese mes no se cobra`, en: `Your visit on ${diaLargo(suya).en} is already paid for and still stands. The one on ${diaLargo(salta).en} is skipped and that month is not charged` };
    if (que === "pausar") aviso = { tpl: suya ? "plan_pausa_pagada" : "plan_pausa", v: { plan: s.plan, dia: diaBi(next), ...(suya ? { visita: diaBi(suya) } : {}) }, biz: s.biz, que: { es: "pausó un mes", en: "paused for a month" }, cl: s.cl, plan: s.plan };
    else aviso = { tpl: "", v: {}, biz: s.biz, que: suya ? { es: `saltó la visita del ${diaBi(salta).es}`, en: `skipped the visit on ${diaBi(salta).en}` } : { es: "saltó la próxima visita", en: "skipped the next visit" }, cl: s.cl, plan: s.plan };
    return { ok: true };
  });
  if (r.ok) await avisarPerdonadas(perd);
  if (r.ok) for (const detalle of perdidas) await (await import("./dinero-alertas")).avisarAlEquipo("plan_visit_lost", { ciudad, detalle });
  if (r.ok) for (const detalle of trabadas) await (await import("./dinero-alertas")).avisarAlEquipo("refund_stuck", { ciudad, detalle });
  if (r.ok) for (const d of devs) await mandarDevolucion(d, { id: "", numero }, false);
  if (r.ok && que === "cancelar" && (visita || perdidas.length)) {
    if (visita) dinero = await devolverVisita(visita as DevVisita, numero);
    const ultimo = visita && dinero ? { pid: (visita as DevVisita).pid, texto: dinero as Bi } : null;
    dinero = await dineroDelPlan(numero, ultimo).catch((e) => { console.error(`[planes] plan ${numero}: lo que se dice del dinero no se pudo leer entero: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return ultimo?.texto ?? null; });
  }
  if (r.ok && aviso) {
    const a = aviso as { tpl: string; v: Record<string, string | Bi>; biz: string; que: Bi; cl: string | null; plan: Bi }, av = await import("./avisos");
    if (dinero) { a.tpl = "plan_cancelado_dev"; a.v = { ...a.v, dinero }; }
    if (a.tpl) await av.avisar(userId, a.tpl, a.v, { href: `/plan/${numero}`, ref: ["plan", numero] });
    await av.avisarNegocio(a.biz, "biz_plan_cambio", { cliente: a.cl ?? { es: "El cliente", en: "The customer" }, que: a.que, plan: a.plan }, { href: `/panel/${a.biz}/hoy`, ref: ["plan", numero] });
  }
  if (r.ok && (que === "tarjeta" || que === "reanudar")) await barrerPlanes({ numero });
  // 29 nov (LAUNCH 9q, revisión de 0243: «si el plan se cancela o pausa con la hoja abierta y el cliente confirma, Stripe cobra») · El cobro del mes que el
  // plan ya no espera (lo saltó, lo pausó o lo canceló mientras iba en camino o esperaba a su banco) se cierra en el acto por su mismo camino
  // (terminarCobroPlan: forzar, mira a Stripe y cancela el intento; la hoja ya no lo puede confirmar), no cuando le toque al barrido (las verificaciones de
  // quien no está se miran cada MIRAR_BANCO_MIN). Si el cliente lo confirmó en ese mismo instante, queda en el libro sin aplicarse y el equipo de dinero
  // decide (offsession_unapplied), como siempre. Con el plan cancelado, vuelve solo si no pagó ninguna visita (cobroTrasCancelar).
  // Revisión de Fable de a6998cf: el cambio del plan ya quedó y se avisó; si este cierre falla, la persona no ve un error (su plan sí cambió) y la
  // segunda pasada del barrido de cobros fuera lo cierra forzando la mirada a Stripe.
  if (r.ok && (que === "saltar" || que === "pausar" || que === "cancelar")) {
    try {
      const CF = await import("./cobro-fuera"), id = (await db().query<{ id: string }>(`select s.id::text from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [numero])).rows[0]?.id;
      const a = id ? await CF.enCamino("plan", id) : null;
      if (a) await terminarCobroPlan(a);
    } catch (e) { console.error(`[planes] cerrar el cobro en camino del plan ${numero} tras «${que}»: lo retoma el barrido`, e); }
  }
  return r.ok ? { ...r, ...(dinero ? { dinero } : {}), ...(dicho ? { dicho } : {}) } : r;
}

/* 27 dic · Con el mes ya cobrado, el que sigue todavía no abrió su fila (plan-meses › abrirMes la abre pasado su día): no hay next_charge_on, pero el próximo cobro sí tiene día. Es el de la visita
   del primer mes sin fila: la que ya esté puesta o, si no, su día del calendario (la misma cuenta que nthDow); z.u es un día 1 y 31·k días después cae siempre dentro del mes k. Solo un plan activo de cada mes, sin nada abierto. `s` = plan_subscriptions. */
const SIGUE_SQL = `case when s.status = 'active' and s.visit_months is null and s.next_charge_on is null and not exists (select 1 from plan_months m where m.plan_id = s.id and m.state = 'open') then (
    select coalesce(pv.dia, nd.dia)::text from (select max(m.month) as u from plan_months m where m.plan_id = s.id) z join cities zc on zc.id = s.city_id cross join generate_series(1, 13) k
      cross join lateral (select date_trunc('month', (z.u + 31 * k)::timestamp)::date as mes) x cross join lateral (select x.mes + ((s.dow - extract(dow from x.mes)::int + 7) % 7) + (s.nth - 1) * 7 as dia) nd
      left join lateral (select min((v.scheduled_at at time zone zc.timezone)::date) as dia from operations v join operations po on po.id = s.operation_id where v.kind = 'appointment' and v.details->>'plan' = po.number and v.status in ('pending', 'confirmed', 'change_proposed') and plan_mes_de_visita(v.details, v.scheduled_at, zc.timezone) = x.mes) pv on true
     where coalesce(pv.dia, nd.dia) >= (now() at time zone zc.timezone)::date order by k limit 1) end`;
/* KG + JP, pieza 6 · Lo que las pantallas necesitan para decir el cobro (lib/plan-cobro-texto). Sobre `s` = plan_subscriptions. Solo lee. */
export const PLAN_COBRO_SQL = `s.visit_months is not null as fijos, exists (select 1 from plan_months m where m.plan_id = s.id) as "conFilas", exists (select 1 from plan_months m where m.plan_id = s.id and m.state = 'review') as revisa,
  exists (select 1 from plan_months m join operations v on v.id = m.visit_op where m.plan_id = s.id and plan_mes_pagado(s.id, m.month) and v.status in ('pending', 'confirmed', 'change_proposed') and v.scheduled_at > now()) as pagada, ${SIGUE_SQL} as sigue`;
export async function cobroDePlan(numero: string): Promise<CobroPlan | null> {
  return (await db().query<CobroPlan>(`select s.status as st, s.next_charge_on::text as prox, s.fail_count::int as fallos, s.retry_on::text as reintento, s.status = 'paused' and s.account_wait_at is not null as espera,
      s.status = 'paused' and s.pause_reason is not null as parado, ${PLAN_COBRO_SQL} from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1 and o.kind = 'plan'`, [numero])).rows[0] ?? null;
}

/* ── Lo que ve la persona ── */
export type PlanVista = {
  vuelve: string | null; // en pausa de un mes: la visita con la que vuelve (HOG-7)
  numero: string; st: "active" | "paused" | "cancelled"; negocio: { id: string; nombre: string; telefono: string | null; foto: string | null; quien: string | null };
  svc: Bi; precio: number; inc: Bi[]; dow: number; nth: number; win: number; meses: number[] | null; casa: string | null; nota: string | null; acceso: string | null;
  proximas: { fecha: string; cita: string | null; m?: number; repone?: boolean }[]; cobros: { seq: number; monto: number; at: string; devuelto: number }[]; proxCobro: string | null; fallos: number; reintento: string | null;
  tarjeta: string | null; empezo: string; visitas: number; cancelado: string | null;
  /* 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · El cobro del mes esperando que confirme con su banco: el intento (solo quien paga ve
     su plan), los minutos que le quedan y cuánto es. */
  banco: { pi: string; min: number; monto: number } | null;
  /* 29 nov (LAUNCH 9q) · Por qué no pasó el último cobro que no pasó: el cliente no lo confirmó con su banco (sinVerificar) o el banco lo rechazó (lo demás).
     La pantalla lo dice como pasó. */
  sinVerificar: boolean;
  /* 29 nov (LAUNCH 9q, 0249) · En pausa porque el negocio no tiene su cuenta de cobro (no es su banco ni su tarjeta): espera sin visitas ni cobros y sigue
     solo cuando el negocio la conecta. La pantalla lo dice con su texto (sin «Reanudar» ni «Cambiar la tarjeta»). */
  espera: boolean;
  /* Decisión DE · En pausa porque el negocio no está dando servicio («negocio»: sigue solo) o porque la persona pidió borrar su cuenta («cuenta»: «Reanudar»), con su texto. */
  razon: "negocio" | "cuenta" | "servicio" | null; parado: Bi | null;
  /* POR-2 · La tarjeta del plan ya no está guardada: «Sin tarjeta: elige una» (no se nombra). */
  sinTarjeta: boolean;
  /* KG + JP, pieza 5 · La visita sobre la que valen «Saltar» y «Pausar», y qué pasa al cancelar, dicho desde las filas. null: el plan no lleva registro por mes. */
  botones: import("./plan-botones").PlanBotones | null;
  /* Meses fijos · Lo que vuelve, lo que revisa el equipo y la visita que sigue en pie si se cancela ahora. null: no aplica. */
  alCancelar: Bi | null;
  /* KG + JP, pieza 6 · Lo del próximo cobro (lib/plan-cobro-texto). */
  cobro: CobroPlan;
};
export async function planVista(userId: string, numero: string): Promise<PlanVista | null> {
  if (!NUM.test(numero)) return null;
  await barrerPlanes({ numero });
  const p = (await db().query<Omit<PlanVista, "proximas" | "cobros" | "parado" | "vuelve" | "botones" | "alCancelar" | "cobro"> & { next: string | null; tz: string; pausaMes: boolean }>(
    `select o.number as numero, s.status as st, jsonb_build_object('id', b.id, 'nombre', b.name, 'telefono', b.phone, 'foto', ${LOGO_NEG("b")},
              'quien', (select display_name from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active' limit 1)) as negocio,
            i.name as svc, s.price_cents as precio, coalesce(i.svc_attrs->'inc', '[]'::jsonb) as inc, s.dow, s.nth, s.window_m as win, s.visit_months as meses, o.details#>>'{casa,dir}' as casa,
            s.note as nota, s.access as acceso, s.next_visit_on::text as next, s.next_charge_on::text as "proxCobro", s.fail_count as fallos, s.retry_on::text as reintento,
            (select upper(coalesce(t.marca, '')) || ' ·· ' || t.l4 from tarjeta_resumen(s.payment_method) t where t.activa limit 1) as tarjeta,
            s.status <> 'cancelled' and (exists (select 1 from tarjeta_resumen(s.payment_method) t where not t.activa) or tarjeta_ajena(s.payment_method, s.user_id)) as "sinTarjeta",
            to_char(s.created_at at time zone ci.timezone, 'FMHH12:MI AM') as empezo, (select count(*)::int from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and v.status = 'done' and not (v.details ? 'repuestaPor')) as visitas, s.cancelled_at::text as cancelado, ci.timezone as tz,
            (select jsonb_build_object('pi', pa.pi, 'min', greatest(1, ceil(extract(epoch from pa.expires_at - now()) / 60))::int, 'monto', pa.amount_cents) from payment_actions pa
              where pa.operation_id = s.operation_id and pa.kind = 'plan' and pa.status = 'pendiente' and pa.expires_at > now() order by pa.created_at desc limit 1) as banco,
            coalesce((select q.last_error = 'plan_sin_verificar' from offsession_charges q where q.kind = 'plan' and q.ref_id = s.id::text and q.status = 'failed' order by q.id desc limit 1), false) as "sinVerificar",
            s.status = 'paused' and s.paused_until is not null as "pausaMes", s.status = 'paused' and s.account_wait_at is not null as espera, case when s.status = 'paused' then s.pause_reason end as razon
       from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id join items i on i.id = s.item_id join cities ci on ci.id = s.city_id
      where s.user_id = $1 and o.number = $2`, [userId, numero])).rows[0];
  if (!p) return null;
  const proximas: PlanVista["proximas"] = [];
  // 29 nov (0249) · El que espera la cuenta de cobro del negocio no tiene visitas hasta que siga (no se muestran fechas que no van a pasar).
  // Decisión DE · En pausa por su razón, o cancelado (S-88): solo la visita ya pagada, si queda una.
  if (p.razon || p.st === "cancelled") proximas.push(...(await db().query<{ fecha: string; cita: string; m: number; repone: boolean }>(`select (scheduled_at at time zone $2)::date::text as fecha, number as cita, (extract(hour from scheduled_at at time zone $2) * 60 + extract(minute from scheduled_at at time zone $2))::int as m, details ? 'repone' as repone from operations where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed' and scheduled_at > now() order by scheduled_at limit 1`, [numero, p.tz])).rows);
  else if (!p.espera) {
    // 24 dic (S-88) · Las que ya están puestas (la que repone a otra también) mandan; los días que toca se suman, menos los de una visita que se cayó: su lugar lo tiene la de repuesto.
    const V = (await db().query<{ fecha: string; cita: string; m: number; repone: boolean; viva: boolean }>(
      `select (scheduled_at at time zone $2)::date::text as fecha, number as cita, (extract(hour from scheduled_at at time zone $2) * 60 + extract(minute from scheduled_at at time zone $2))::int as m, details ? 'repone' as repone, status = 'confirmed' and scheduled_at > now() as viva
         from operations where kind = 'appointment' and details->>'plan' = $1 and (scheduled_at at time zone $2)::date >= (now() at time zone $2)::date
          and (status in ('confirmed', 'done') or status = 'cancelled' and cancel_reason in ${REPONEN_SQL}) order by scheduled_at limit 24`, [numero, p.tz])).rows;
    for (const v of V) if (v.viva) proximas.push({ fecha: v.fecha, cita: v.cita, m: v.m, repone: v.repone });
    // HOG-7 · en pausa de un mes vuelve en su próxima visita, no en la que se acaba de quitar. HGR-32 · En pausa por la tarjeta no hay visitas: solo la que ya esté puesta.
    let f = p.st === "paused" && !p.pausaMes ? null : p.next;
    // KG + JP · Con registro por mes, el mes que ya tiene su visita (aunque se haya movido de día, o ya se dio) no pone además la fecha del calendario.
    const con = new Set((await db().query<{ mes: string }>(
      `select left(m.month::text, 7) as mes from plan_months m join plan_subscriptions s on s.id = m.plan_id join operations o on o.id = s.operation_id where o.number = $1 and exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number
          and plan_mes_de_visita(v.details, v.scheduled_at, $2) = m.month and plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone $2)::date, (now() at time zone $2)::date) <> 'fuera')`, [numero, p.tz])).rows.map((r) => r.mes));
    for (let k = 0; f && k < 5; k++) { if (!con.has(f.slice(0, 7)) && !V.some((v) => v.fecha === f)) proximas.push({ fecha: f, cita: null }); f = siguienteVisita(f, p.dow, p.nth, p.meses); }
    proximas.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.m ?? 0) - (b.m ?? 0))).splice(4);
  }
  const cobros = (await qAcceso<{ seq: number; monto: number; at: string; devuelto: number }>({ usuario: userId }, `select seq, amount_cents as monto, captured_at::text as at, refunded_cents as devuelto from payments py join operations o on o.id = py.operation_id where o.number = $1 and py.kind = 'plan' and py.status in ('captured', 'partially_refunded', 'refunded') order by seq desc limit 12`, [numero])).rows;
  const botones = p.st === "cancelled" ? null : await txAcceso({ usuario: userId }, async (c) => (await import("./plan-botones")).botonesDelPlan(c, numero));
  // El plan ya se leyó como de esta persona; la cuenta mira también disputas y devoluciones, con el acceso del sistema.
  const alCancelar = p.st === "cancelled" || !p.meses?.length ? null : await txAcceso({ sistema: "planes" }, async (c) => (await import("./plan-botones")).alCancelarFijo(c, numero));
  const { next: vuelve, tz: _t, pausaMes, ...rest } = p;
  return { ...rest, vuelve: pausaMes ? vuelve : null, parado: p.razon ? PLAN_PARADO[p.razon] : null, proximas, cobros, botones, alCancelar, cobro: (await cobroDePlan(numero))! };
}

/* ── El panel: los planes del negocio (próxima visita de cada uno) ── */
/* 29 nov (LAUNCH 9q «El panel del negocio no dice que el cobro del mes de un plan espera al banco del cliente») · banco: el cobro del mes espera que el
   cliente lo confirme con su banco (su verificación pendiente y viva, la misma que ve el cliente en su plan y el Super Admin en Transacciones).
   29 nov (LAUNCH 9q, 0249) · espera: el plan espera la cuenta de cobro del negocio (la misma marca que ve el cliente en su plan y el Super Admin). */
export type PlanPanelFila = { numero: string; quien: string; svc: Bi; st: string; next: string | null; precio: number; cobros: number; fallos: number; banco: boolean; espera: boolean; parado: boolean; cobro: CobroPlan };
export async function planesNegocio(negocio: string): Promise<PlanPanelFila[]> {
  await barrerPlanes({ negocio });
  // HGR-31 · La visita del mes que ya se dio no es la «próxima»: sin otra puesta, se dice la del mes que sigue.
  const L = (await db().query<Omit<PlanPanelFila, "cobro"> & Omit<CobroPlan, "parado" | "fallos" | "espera" | "st"> & { dada: boolean; dow: number; nth: number; meses: number[] | null }>(
    `select /* pantalla */ o.number as numero, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien, i.name as svc, s.status as st,
            case when s.status = 'paused' and s.fail_count >= 3 then p.puesta else coalesce(p.puesta, s.next_visit_on::text) end as next, s.price_cents as precio, s.charges_ok as cobros, s.fail_count as fallos, -- en pausa por la tarjeta, solo la visita que ya esté puesta (HGR-32)
            p.puesta is null and exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and v.status = 'done' and plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) = date_trunc('month', s.next_visit_on::timestamp)::date) as dada,
            s.dow, s.nth, s.visit_months as meses, s.next_charge_on::text as prox, s.retry_on::text as reintento, ${PLAN_COBRO_SQL},
            exists (select 1 from payment_actions pa where pa.operation_id = s.operation_id and pa.kind = 'plan' and pa.status = 'pendiente' and pa.expires_at > now()) as banco,
            s.status = 'paused' and s.account_wait_at is not null as espera, s.status = 'paused' and s.pause_reason is not null as parado
       from plan_subscriptions s join operations o on o.id = s.operation_id join users u on u.id = s.user_id join items i on i.id = s.item_id join cities ci on ci.id = s.city_id
       cross join lateral (select min((v.scheduled_at at time zone ci.timezone)::date)::text as puesta from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and v.status = 'confirmed' and v.scheduled_at > now()) p
      where s.business_id = $1 and s.status <> 'cancelled' order by s.next_visit_on nulls last limit 50`, [negocio])).rows;
  return L.map(({ dada, dow, nth, meses, fijos, conFilas, prox, reintento, revisa, pagada, sigue, ...x }) => ({ ...x, next: dada && x.next ? visitaOtroMes(x.next, dow, nth, meses) : x.next,
    cobro: { st: x.st, fijos, conFilas, prox, fallos: x.fallos, reintento, revisa, pagada, sigue, espera: x.espera, parado: x.parado } }));
}
