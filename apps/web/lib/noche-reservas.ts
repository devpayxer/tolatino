import { yaEraDeOtro } from "./de-quien";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { randomUUID } from "node:crypto";
import { soloCobros, type VarsNegocio } from "./aviso-dinero";
import { pagoDicho } from "./deposito-comun";
import "server-only";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { soloLectura } from "./vista-equipo";
import { VE_LA_CASA } from "./lugar-pedido";
import { FOTO_NEG } from "./foto-se-ve";
import { CONTROL_OK, CON_PRECIO_CATALOGO, DE_LA_OPERACION } from "./visible-publico";
import { diasEspeciales, rangosDia } from "./dias-especiales";
import { negocioSeFue, sinParte, textoParte, textoParteFuera } from "./partes-vivas";
import { COLA_AYUDA_SQL } from "./colas";
import { cfgSql, valor } from "./config";
import { randomInt } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { vigilarNoche } from "./noche-vigilar";
import { sinCobro } from "./encendido-pendiente";
import { cobrarYDecir, porDecir } from "./cobro-dicho";
import { cobrarOperacion, comision, devolucionesDe, devolverAlCancelar, registrarRetencion, soltarOtroMonto, soltarRetencion, SWEEP, type Retenida } from "./cobros";
import { guardia } from "./guardia-retencion";
import { avisarSuDinero, dicho, dineroNegocio, llaveSalida, saldar, seDebe } from "./devolucion-sola";
import { contar, dineroAlCancelar, dineroAlCancelarCliente, dineroAlNegocio, faltaCobros, pideSoltarSi, sinDevoluciones, soltadaO, vistaDevuelta, vistaSoltada, type DevCuenta, type SoltadaVista } from "./devolucion-cancelar";
import { db, tx } from "./db";
import { AHORA_PIDE } from "./cuenta-activa";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { herramientaNoche, NOCHE_SQL } from "./noche";
import { corteAlConfirmar, coverAl, coverDeL, coverSube, decidirDuda, diaNoche, hNoche, mesaPuertaL, montosNoche, pierdeAlCancelar, usdN, type Bi, type CoverDe, type FinClaro, type FinDuda, type HerrNoche, type MesaCuenta, type VistoNoche } from "./noche-comun";
import { pasarela } from "./pagos/pasarela";
import { bancoPide } from "./pagos/verificacion";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { precioCambio } from "./total-servicio";
import { formaAbierta, formaExigir } from "./formas-lugar";
import { FORMA_CERRADA } from "./formas-lugar-comun";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { cargoVisto, montoVisto } from "./monto-visto";
import { adelantoAbierto, contestarAdelanto, proponerAdelanto, yaEsHora, type Cuando } from "./ya-es-hora";

/* La lista de la noche y la mesa / VIP (Fase 4 · 4nc · fase4-noche.md §3 y §4nc · neg-noche-flow.js).
   - Una lista o una mesa es una operación `night` (N-7101…). La noche es la fecha de la tarde en que abre (corte 6 AM).
   - LISTA: anotarse no cobra nada ($0, sin tarjeta). Queda al instante (confirmed) con su código de puerta. En la puerta paga lo
     COPIADO al enviar (precio de la lista hasta la hora de la lista; después, el cover de esa noche). Salir de la lista: siempre gratis.
   - MESA / VIP: con depósito, se RETIENE al enviar y se COBRA al confirmar; sin respuesta en `reply_min` (o 15 min antes de la llegada),
     «No hay mesa» u «Otra hora» que no aceptas → se libera completo. Cancelar antes del corte (6 PM de esa noche, o 2 h antes si llegas
     antes de las 8 PM) → devolución completa; después → el depósito se queda con el local. El local cancela → devolución completa siempre.
   - Cupo real: las mesas de ese tipo (svc_attrs.tables) menos las reservas vivas de ese tipo esa noche, con el candado
     `noche:{negocio}:{noche}:{item}` (dos clientes no se llevan la última mesa). Lo que el local cambie después no toca lo enviado.
   - To'Latino nunca cobra cover, tragos ni el mínimo (guardián coverNuncaEnLaApp). La app no pide fecha de nacimiento ni guarda
     imágenes de identificación (guardián sinImagenDeID). El código de puerta nunca sale en vistas públicas ni en SMS (codigoPuerta). */
type Q = Pool | PoolClient;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/, YMD = /^\d{4}-\d{2}-\d{2}$/;
export const NUM_N = /^N-\d{1,10}$/;
export const OCASION = ["bailar", "cumple", "despedida", "celebra"] as const;
const VIVAS = ["pending", "change_proposed", "confirmed"];
const no = (es: string, en: string, extra?: Record<string, true>) => ({ ok: false as const, msg: { es, en } as Bi, ...extra });
/* El corte para cancelar gratis (Preguntas #3): las 6 PM de esa noche, o 2 h antes de la llegada si llegas antes de las 8 PM. */
/* 9n-3 · `base` = noche_corte_min de Configuración (360 = 6 PM de fábrica): el corte nunca cae a menos de 2 h antes de la llegada. Con 360 es el de siempre. */
export const corteMin = (llegada: number, base: number) => Math.max(0, Math.min(base, llegada - 120));

type Svc = { id: string; k: "lista" | "mesa" | "vip"; name: Bi; desc: Bi; cents: number; gratis: boolean; pax: number; tables: number; dep: number; hr: boolean; cov: boolean | null; until: number | null; inc: Bi[]; foto: string | null; dows: number[] };
/* C-0a · `op`: la solicitud ya hecha a la que el negocio le propone un cambio; su artículo se lee aunque hoy su control no lo deje salir (DE_LA_OPERACION). */
/* `bloquea` (S-46) lee la fila bloqueada para confirmar una solicitud ya hecha: el local puede contestarla aunque haya dejado de ofrecerla. */
async function servicio(c: Q, negocio: string, id: string, op: string | null = null, bloquea = false): Promise<Svc | null> {
  const sql =
    `select i.id::text, i.svc_kind as k, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, coalesce((i.svc_attrs->>'pax')::int, 10) as pax,
            greatest(1, coalesce((i.svc_attrs->>'tables')::int, 1)) as tables, case when i.is_free then 0 else coalesce(i.deposit_cents, 0) end as dep, i.is_free as gratis, coalesce((i.svc_attrs->>'hr')::boolean, false) as hr, (i.svc_attrs->>'cov')::boolean as cov,
            (i.svc_attrs->>'until')::int as until, coalesce(i.svc_attrs->'inc', '[]'::jsonb) as inc, i.photos[1] as foto,
            coalesce((select array_agg(x::int) from jsonb_array_elements_text(coalesce(i.svc_attrs->'dows', '[]'::jsonb)) x), '{}') as dows
       from items i where i.id = $2::bigint and i.business_id = $1 and i.module = 'svc' and i.removed_at is null and (i.sell or $4::boolean) and i.status = 'live' and i.svc_kind in ('lista', 'mesa', 'vip') and (${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$3")}) and ${CON_PRECIO_CATALOGO("i")}`;
  return (await c.query<Svc>(bloquea ? `${sql} for share of i` : sql, [negocio, id, op, bloquea])).rows[0] ?? null;
}

/* El local y sus 7 noches: si abre, a qué hora abre y cierra (minutos desde las 12 PM), el cover de esa noche y los minutos de ahora. */
/* Las reservas o los servicios del local, en pausa por el equipo (modules_off): la misma pregunta al pedir y al confirmar. */
const enPausa = (off: Record<string, unknown> | null) => !!(off?.rsv || off?.svc);
type Ctx = { id: string; name: string; city: string; tz: string; plan: string; mods: string[]; off: Record<string, unknown>; cuenta: string | null; mes: string; address: string | null; alConfirmar: boolean;
  phone: string | null; foto: string | null; ciudad: string; hoy: string; ahoraN: number; reply: number; hold: number; listCap: number | null };
async function contexto(c: Q, negocio: string): Promise<Ctx | null> {
  const x = (await c.query<Ctx>(
    `select b.id, b.name, b.city_id as city, ci.timezone as tz, coalesce(st.plan, 'free') as plan, b.modules_on as mods, coalesce(b.modules_off, '{}'::jsonb) as off, case when b.works_from_home then null else b.address end as address, (b.works_from_home and b.address is not null) as "alConfirmar", b.phone, ci.name as ciudad,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            (select k.cuenta from negocio_cuenta_cobro(b.id) k where k.cobra) as cuenta,
            to_char(now() at time zone ci.timezone, 'YYYY-MM') as mes, ${NOCHE_SQL("now()", "ci.timezone")}::text as hoy,
            (extract(epoch from (now() at time zone ci.timezone) - (${NOCHE_SQL("now()", "ci.timezone")} + time '12:00')) / 60)::int as "ahoraN",
            coalesce(s.reply_min, ${cfgSql("noche_responder_min")}) as reply, coalesce(s.hold_min, ${cfgSql("noche_mesa_guardada_min")}) as hold, s.list_cap as "listCap"
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id left join noche_settings s on s.business_id = b.id
      where b.id = $1 and b.status = 'active' and b.category_id = 'NEG-NOCHE'`, [negocio])).rows[0] ?? null;
  return sinCobro("noche-reservas", x && { ...x, cuenta: pasarela.cuentaUsable(x.cuenta) }); // la misma «cuenta activa» que ve su página
}
const hm = (s: string) => { const [h, m] = s.split(":").map(Number) as [number, number]; return h * 60 + m; };
export type NocheOpcion = { fecha: string; dow: number; abre: boolean; slots: number[]; cupo: number | null; cover: number; after: { min: number; cents: number } | null; llena: boolean; cierra: number | null };
/* Las noches (hoy y 6 más) con las horas de llegada: cada 30 min desde que abre hasta la hora de la lista (lista) o 2 h antes del
   cierre (mesa); hoy, solo las que faltan (15 min de margen). El cupo de mesas sale de las reservas vivas, nunca al azar. */
/* Lo más cerca que se puede pedir una hora de esta noche (min). La mesa: 15 de «respond_by» antes de la hora + 4 que pide enviar() = 19 → 20. */
const LISTA_CERCA_MIN = 15, MESA_CERCA_MIN = 20;
async function noches(c: Q, x: Ctx, s: Svc): Promise<NocheOpcion[]> {
  if (!x) return []; // Decisión DE · la ficha de lo ya aceptado se abre aunque el negocio no esté publicado: no hay nada que ofrecer
  const h = await herramientaNoche(x.id, c);
  if (!h) return [];
  const H = (await c.query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and coalesce(module, '') = ''`, [x.id])).rows;
  const de = await diasEspeciales(c, x.id, x.hoy, 7); // 9n-10 · feriados, días propios y temporada
  const usados = (await c.query<{ d: string; n: number; p: number }>(
    `select night_date::text as d, count(*) filter (where details->>'item' = $2)::int as n, coalesce(sum(party_size) filter (where details->>'k' = 'lista'), 0)::int as p
       from operations where business_id = $1 and kind = 'night' and status = any($3::text[]) and night_date between $4::date and $4::date + 6 group by night_date`, [x.id, s.id, VIVAS, x.hoy])).rows;
  return h.noches.map((n, i) => {
    const r0 = rangosDia(H, de, n.fecha), rg = r0.length ? r0 : null;
    const vale = !s.dows.length || s.dows.includes(n.dow);
    if (!rg || !vale || (s.k === "lista" && !h.lista)) return { fecha: n.fecha, dow: n.dow, abre: false, slots: [], cupo: null, cover: n.cover, after: null, llena: false, cierra: null };
    const abre = Math.max(0, hm(rg[0]![0]) - 720), ult = rg[rg.length - 1]!, cierra = hm(ult[1]) <= hm(ult[0]) ? hm(ult[1]) + 720 : hm(ult[1]) - 720;
    const hasta = s.k === "lista" ? (h.listaHasta ?? 660) - 30 : cierra - 120;
    const slots: number[] = [];
    // Esta noche: solo las horas que se pueden enviar. La mesa (no la lista) pide que el local tenga tiempo de contestar: enviar() rechaza si
    // «respond_by» (la hora − 15 min) queda a 4 min o menos → la hora tiene que ser > ahora + 19. Antes se ofrecía > ahora + 15 y, en esa
    // ventana de 4 minutos, se elegía una hora que el servidor rechazaba (confirmación 44658035571, noc4c). Guardián nocheHorasQueSeEnvian.
    const cerca = s.k === "lista" ? LISTA_CERCA_MIN : MESA_CERCA_MIN;
    for (let m = Math.ceil(abre / 30) * 30; m <= hasta; m += 30) if (i > 0 || m > x.ahoraN + cerca) slots.push(m);
    const u = usados.find((z) => z.d === n.fecha);
    const cupo = s.k === "lista" ? null : Math.max(0, s.tables - (u?.n ?? 0));
    const llena = s.k === "lista" && x.listCap != null && (u?.p ?? 0) >= x.listCap;
    return { fecha: n.fecha, dow: n.dow, abre: true, slots, cupo, cover: n.cover, after: h.afterMin != null && h.afterCents != null && h.afterCents > n.cover ? { min: h.afterMin, cents: h.afterCents } : null, llena, cierra };
  });
}

/* ── La pantalla de reservar (APP-NEG-NOCHE-RESERVA): el servicio, las noches con sus horas y cupo, la edad y el depósito ── */
export type BookingNoche = {
  negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; ciudad: string; foto: string | null };
  svc: Omit<Svc, "dows" | "tables">; noches: NocheOpcion[]; edad: 18 | 21; listaHasta: number | null; hold: number; reply: number; corte: number; ahoraN: number;
  booking: boolean; dep: number; free: boolean; mias: { numero: string; fecha: string }[];
};
export async function bookingNoche(negocio: string, svcId: string, userId: string | null): Promise<BookingNoche | null> {
  if (!ID.test(svcId)) return null;
  const x = await contexto(db(), negocio);
  const s = x ? await servicio(db(), negocio, svcId) : null;
  if (!x || !s) return null;
  const h = (await herramientaNoche(negocio))!;
  const pro = x.plan === "pro", booking = (x.mods ?? []).includes("rsv") && !enPausa(x.off);
  // Free (Preguntas #7): lista y mesa sin depósito ni tarjeta, tope del mes. Pro sin cuenta de cobro: sin depósito.
  const dep = s.k !== "lista" && pro && x.cuenta ? s.dep : 0;
  if (dep > 0 && !(await formaAbierta("mesa_deposito", negocio))) return null; // DI (0787) · una mesa con depósito, solo donde está abierto
  const mias = userId ? (await db().query<{ numero: string; fecha: string }>(
    `select number as numero, night_date::text as fecha from operations where user_id = $1 and business_id = $2 and kind = 'night' and status = any($3::text[]) and night_date >= $4::date`, [userId, negocio, VIVAS, x.hoy])).rows : [];
  const { dows: _d, tables: _t, ...svc } = { ...s, dep }; // IV (POR-6) · el depósito que viaja es el que se cobra
  return { negocio: { id: x.id, nombre: x.name, direccion: x.address, alConfirmar: x.alConfirmar, ciudad: x.ciudad, foto: x.foto }, svc, noches: await noches(db(), x, s), edad: h.edad,
    listaHasta: h.listaHasta, hold: x.hold, reply: x.reply, corte: await valor("noche_corte_min"), ahoraN: x.ahoraN, booking, dep, free: !pro, mias };
}

/* ── Anotarse en la lista / pedir la mesa ── */
/* `visto`: SIEMPRE lo que la pantalla enseñó (S-48). */
export type NocheIn = { vistoGratis?: boolean; visto?: VistoNoche; svc: string; noche: string; llega: number; pax: number; ocasion?: string | null; nota?: string; sms?: boolean; pm?: string | null; clave: string };
type Res = { ok: true; numero: string } | { ok: false; msg: Bi; precio?: true; tarjeta?: true; hora?: true; verificar?: import("./pagos/pasarela").Verificar };
export async function reservarNoche(userId: string, negocio: string, f: NocheIn, entorno: string): Promise<Res> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.svc)) || !YMD.test(String(f?.noche))) return no("Revisa tu solicitud y vuelve a intentarlo.", "Check your request and try again.");
  const nota = String(f.nota ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 200);
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const llega = Math.floor(Number(f.llega)), pax = Math.floor(Number(f.pax));
  const ocasion = f.ocasion && (OCASION as readonly string[]).includes(f.ocasion) ? f.ocasion : null;
  const c = await db().connect();
  const gd = guardia(c);
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number }; }
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "noche", negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    // El candado de ese tipo de mesa esa noche: el cupo se cuenta y se toma dentro de él.
    await c.query(`select pg_advisory_xact_lock(hashtext('noche:' || $1 || ':' || $2 || ':' || $3))`, [negocio, f.noche, f.svc]);
    const x = await contexto(c, negocio);
    const s = x ? await servicio(c, negocio, String(f.svc)) : null;
    if (!x || !s) { await c.query("rollback"); return no("Eso no se pide en línea.", "That is not requested online."); }
    const cambio = precioCambio(f.vistoGratis, s);
    if (cambio) { await c.query("rollback"); return no(cambio.es, cambio.en, { precio: true }); }
    if (!(x.mods ?? []).includes("rsv") || enPausa(x.off)) { await c.query("rollback"); return no(`${x.name} no toma listas ni mesas en línea por ahora: llama al local.`, `${x.name} is not taking lists or tables online right now: call the venue.`); }
    const lista = s.k === "lista";
    if (lista && (await sinVigencia(c, negocio, s.id))) { await c.query("rollback"); return no("Eso no se pide en línea.", "That is not requested online."); } // S-46
    if (!(pax >= 1 && pax <= Math.min(s.pax, lista ? 20 : 50))) { await c.query("rollback"); return no(`Hasta ${Math.min(s.pax, lista ? 20 : 50)} personas.`, `Up to ${Math.min(s.pax, lista ? 20 : 50)} people.`); }
    const N = (await noches(c, x, s)).find((n) => n.fecha === f.noche);
    if (!N || !N.abre) { await c.query("rollback"); return no("Esa noche no abre. Elige otra.", "That night it is closed. Pick another.", { hora: true }); }
    if (!N.slots.includes(llega)) { await c.query("rollback"); return no("Elige a qué hora llegan.", "Pick when you arrive.", { hora: true }); }
    if (!lista && (N.cupo ?? 0) < 1) { await c.query("rollback"); return no("Ya no quedan mesas de ese tipo esa noche. Elige otra noche.", "No tables of that kind are left that night. Pick another night.", { hora: true }); }
    if (lista && N.llena) { await c.query("rollback"); return no("La lista de esa noche está llena. Puedes entrar con el cover normal.", "That night's list is full. You can get in with the regular cover.", { hora: true }); }
    // Una lista viva por cliente, local y noche; como mucho 3 mesas esperando respuesta.
    if (lista && (await c.query(`select 1 from operations where user_id = $1 and business_id = $2 and kind = 'night' and night_date = $3::date and details->>'k' = 'lista' and status = any($4::text[])`, [userId, negocio, f.noche, VIVAS])).rowCount) {
      await c.query("rollback"); return no("Ya estás en la lista de esa noche.", "You are already on that night's list.");
    }
    if (!lista && ((await c.query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1 and kind = 'night' and status in ('pending', 'change_proposed')`, [userId])).rows[0]?.n ?? 0) >= 3) {
      await c.query("rollback"); return no("Tienes 3 mesas esperando respuesta. Espera a que te contesten.", "You have 3 tables waiting for a reply. Wait for an answer.");
    }
    const pro = x.plan === "pro";
    if (!pro) {
      const r = (await c.query<{ cap: number; usados: number }>(`select cfg_int('free_ops_cap') as cap, (select count(*)::int from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2) as usados`, [x.id, x.mes])).rows[0];
      if (r && r.usados >= r.cap) { await c.query("rollback"); return no(`${x.name} no recibe más listas ni mesas en línea este mes. Llama al local.`, `${x.name} takes no more online lists or tables this month. Call the venue.`); }
    }
    // Mesa: el local responde en reply_min, y nunca después de 15 min antes de la llegada.
    const h = (await herramientaNoche(negocio, c))!;
    const dep = lista || !pro || !x.cuenta ? 0 : s.dep;
    if (dep > 0 && !(await formaExigir(c, "mesa_deposito", negocio))) { await c.query("rollback"); return { ok: false, msg: FORMA_CERRADA }; } // DI (0787), antes de retener
    // S-48 · Lo que la persona vio contra lo que se acaba de leer: el depósito y el total, y aparte lo de cada persona en la puerta (no siempre va en el total). Si algo subió, no se retiene nada.
    const mesa: MesaCuenta = { gratis: s.gratis, hr: s.hr, cents: s.cents, cover: N.cover, after: N.after, llega, ...(lista || s.cov == null ? {} : { cov: s.cov }), pax };
    const m = montosNoche(mesa, dep, lista ? { hasta: h.listaHasta } : undefined);
    const v = montoVisto(f.visto, { total: m.total, deposito: m.deposito });
    const w = montoVisto({ total: f.visto?.cover }, { total: m.cover }), otra = !!f.visto && f.visto.hr !== m.hr;
    if (!v.vale) { await c.query("rollback"); const t = lista || m.hr || !dep ? puertaNueva(mesa, dep, lista ? h.listaHasta : undefined, !f.visto) : v.msg; return no(t.es, t.en, { precio: true }); }
    if (!w.vale || otra) { await c.query("rollback"); const t = puertaNueva(mesa, dep, lista ? h.listaHasta : undefined, !f.visto); return no(t.es, t.en, { precio: true }); }
    // Si el total solo es menor porque el local dejó de decir si el cover va aparte, el precio no bajó.
    const soloCover = !lista && s.cov == null && f.visto!.deposito === m.deposito && f.visto!.total === montosNoche({ ...mesa, cov: false }, dep).total && f.visto!.total !== m.total;
    const bajo = w.bajo || (v.bajo && !soloCover);
    const numero = `N-${(await c.query<{ n: string }>(`select nextval('night_seq')::text as n`)).rows[0]!.n}`;
    let ret: Awaited<ReturnType<typeof pasarela.retener>> | null = null, fee = 0;
    if (dep > 0) {
      const pm = typeof f.pm === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(f.pm) ? f.pm : null;
      if (!pm) { await c.query("rollback"); return no(...AHORA_PIDE, { tarjeta: true, precio: true }); }
      fee = Math.min(await comision(c, "noche", dep), dep);
      const tv = await tarjetaParaCobrar(userId, pm);
      if (!tv.ok) { await c.query("rollback"); return no(tv.mensaje.es, tv.mensaje.en); }
      const cliente = await pasarela.cliente(userId, pm).catch(() => null);
      // S-48 · Si el depósito cambió mientras el banco verificaba, lo que verificó no se reusa: se suelta y se pide el de ahora.
      const idem = `noche-${f.clave}-${pm.slice(-24)}`;
      await ponerAcceso(c, { usuario: userId }); // payment_actions tiene RLS: sin declararse no se vería la retención vieja
      if (!(await soltarOtroMonto(c, { base: idem, monto: dep, userId, negocio: x.id, ciudad: x.city, numero }))) { await c.query("rollback"); return no("Tu banco no respondió. Prueba de nuevo en un momento.", "Your bank did not respond. Try again in a moment."); }
      ret = await pasarela.retener({ centavos: dep, comision: fee, destino: x.cuenta!, pm, cliente, idem: `noche-${f.clave}-${pm.slice(-24)}`, usuario: { id: userId, negocio: x.id, ciudad: x.city }, meta: { night: numero, business_id: x.id } });
      if (!ret.ok) { await c.query("rollback"); return no(ret.mensaje.es, ret.mensaje.en, { tarjeta: true }); }
      const suya: Retenida = { pi: ret.pi, que: { es: `Reserva de noche (se retuvo el depósito y no se guardó)`, en: `Night booking (deposit held and not saved)` }, monto: dep, persona: userId, negocio: x.id, ciudad: x.city, llave: idem };
      if (ret.estado === "accion") { await c.query("rollback"); return bancoPide(ret, suya); }
      await gd.tomar(suya);
    } else {
      // El banco ya había verificado un depósito y ahora no se pide ninguno: esa retención se suelta (si no se pudo, la suelta el barrido).
      await ponerAcceso(c, { usuario: userId });
      await soltarOtroMonto(c, { base: `noche-${f.clave}-`, prefijo: true, monto: 0, userId, negocio: x.id, ciudad: x.city, numero });
    }
    // El código de la puerta: 4 cifras, único entre las reservas vivas de esa noche (el índice lo garantiza).
    const usados = new Set((await c.query<{ d: string }>(`select door_code as d from operations where business_id = $1 and night_date = $2::date and kind = 'night' and door_code is not null and status = any($3::text[])`, [negocio, f.noche, VIVAS])).rows.map((z) => z.d));
    let code = "";
    for (let k = 0; k < 50 && (!code || usados.has(code)); k++) code = String(randomInt(1000, 10000));
    // Lo de la puerta se COPIA al enviar: si el local cambia la herramienta después, lo enviado no cambia.
    const det = { ...(s.gratis ? { gratis: true } : {}), ...(bajo ? { bajo: true } : {}), k: s.k, item: s.id, svc: s.name, night: f.noche, arrive: llega, occ: ocasion, door_cents: lista ? s.cents : null, list_until: lista ? h.listaHasta : null,
      cover_cents: N.cover, after: N.after, min_cents: lista || s.hr ? null : s.cents, hr: s.hr, ...(s.hr ? { hr_cents: s.cents } : {}), ...(lista || s.cov == null ? {} : { cov: s.cov }), edad: h.edad, hold: x.hold, sms: f.sms !== false, cut: lista ? null : corteMin(llega, await valor("noche_corte_min")), inc: s.inc };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, customer_note, details, party_size, night_date, door_code,
                               subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, confirmed_at, free_quota_month, client_key, is_test)
       values ($1, 'night', $2, $3, $4, $5, ($6::date + time '12:00' + make_interval(mins => $7::int)) at time zone $8, 60, 0, nullif($9, ''), $10::jsonb, $11, $6::date, $12,
               0, 0, $13, $14, case when $5 = 'pending' then least(now() + make_interval(mins => $15::int), ($6::date + time '12:00' + make_interval(mins => $7::int - 15)) at time zone $8) end,
               case when $5 = 'confirmed' then now() end, $16, $17, $18) returning id::text`,
      [numero, x.city, x.id, userId, lista ? "confirmed" : "pending", f.noche, llega, x.tz, nota, JSON.stringify(det), pax, code, dep, dep > 0 ? "app" : "none", x.reply,
        pro ? null : x.mes, f.clave, entorno !== "produccion"])).rows[0]!.id;
    if (!lista && (await c.query<{ ok: boolean }>(`select respond_by > now() + interval '4 minutes' as ok from operations where id = $1::bigint`, [op])).rows[0]?.ok === false) {
      await gd.deshacer();
      return no("Esa hora ya está muy cerca para que te confirmen: elige una más tarde o llama al local.", "That time is too close for them to confirm: pick a later one or call the venue.", { hora: true });
    }
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, $4, 0, 0, 0, '[]'::jsonb)`, [op, s.id, JSON.stringify(s.name), pax]);
    if (ret?.ok) await registrarRetencion(c, { opId: op, userId, negocio: x.id, city: x.city, total: dep, comision: fee, r: ret, pm: f.pm ?? undefined, kind: "deposit" });
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, $2, 'user', $3)`, [op, lista ? "night_list" : "night_sent", userId]);
    await cerrarLlave(c, userId, f.clave, "noche", negocio, { numero }); // Seguridad · S-65
    await gd.guardar();
    return { ok: true, numero };
  } catch (err) {
    await gd.fallo();
    const fuera = textoParteFuera(err, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw err;
  } finally {
    c.release();
  }
}

/* S-48 · Lo que se paga ahora, dicho como en la pantalla, cuando «el total» no lo dice (la lista, por hora, sin depósito o el cover que cambió). */
function puertaNueva(m: MesaCuenta, dep: number, hasta?: number | null, falta = false): Bi {
  const t = (es: boolean) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b), k = hasta === undefined ? montosNoche(m, dep) : montosNoche(m, 0, { hasta });
    const base = hasta === undefined ? mesaPuertaL(m, es) : m.cents ? E2(`${usdN(m.cents)} por persona`, `${usdN(m.cents)} per person`) : E2("gratis", "free");
    const cover = hasta !== undefined ? E2(`; después, ${k.cover ? `cover ${usdN(k.cover)}` : "sin cover"}`, `; after that, ${k.cover ? `${usdN(k.cover)} cover` : "no cover"}`) : !m.gratis && m.cov === undefined && k.cover ? E2(`; el cover de esa noche es ${usdN(k.cover)} por persona`, `; that night's cover is ${usdN(k.cover)} per person`) : "";
    return `${base}${cover}${dep ? E2(`; depósito ${usdN(dep)}`, `; ${usdN(dep)} deposit`) : ""}`; };
  return { es: `Revisa lo que se paga antes de enviar. Ahora es: ${t(true)}. Mira que esté bien y envía otra vez.${falta ? " Si vuelve a salir, actualiza la pantalla." : ""} No se cobró nada.`, en: `Check what you pay before you send. It is now: ${t(false)}. Make sure it is right and send it again.${falta ? " If this shows up again, refresh the screen." : ""} Nothing was charged.` };
}

/* ── Datos y avisos ── */
type Op = { id: string; num: string; codigo: string | null; biz: string; negocio: string; uid: string; cliente: string | null; status: string; detail: string | null; night: string; tz: string; city: string; det: Record<string, unknown>;
  pax: number; dep: number; pay: string | null; pid: string | null; amount: number | null; refunded: number | null; code: string | null; nowN: number; hoy: string };
/* El código de una noche que nadie aceptó deja de valer (lib/partes-cierre.ts, dentro de su transacción). */
export const soltarCodigo = (c: PoolClient, op: string) => c.query(`update operations set door_code = null where id = $1::bigint`, [op]);
const SEL_NOCHE = `select o.id::text, o.number as num, o.business_id as biz, b.name as negocio, o.user_id::text as uid, nullif(u.first_name, '') as cliente, o.status, o.status_detail as detail,
                    o.night_date::text as night, c.timezone as tz, o.city_id as city, o.details as det, o.party_size as pax, o.deposit_cents as dep, o.pay_status as pay,
                    p.id::text as pid, p.failure_code as codigo, p.amount_cents as amount, p.refunded_cents as refunded, o.door_code as code,
                    (extract(epoch from (now() at time zone c.timezone) - (o.night_date + time '12:00')) / 60)::int as "nowN", ${NOCHE_SQL("now()", "c.timezone")}::text as hoy
               from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id
               left join payments p on p.operation_id = o.id and p.kind = 'deposit'`;
async function leerNoche(c: Q, where: string, args: unknown[], lock = false): Promise<Op | null> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — leerNoche() es privada y cada llamada de este archivo pasa una condición fija con $1/$2
  return (await c.query<Op>(`${SEL_NOCHE} where o.kind = 'night' and ${where}${lock ? " for update of o" : ""}`, args)).rows[0] ?? null;
}
/* Seguridad · S-02 · Leer fuera de una transacción, con quién pide declarado (el cobro tiene RLS: sin declarar se leería «sin cobro»). */
async function leerNocheComo(a: Acceso, where: string, args: unknown[]): Promise<Op | null> {
  return txAcceso(a, (c) => leerNoche(c, where, args));
}
/* 25 nov (LAUNCH e) · La noche del aviso en los dos idiomas (avisos › avisar pone la de quien lo recibe: antes «el sábado» también en un aviso en inglés). */
const nocheL = (o: Pick<Op, "night" | "hoy">): Bi => { const d = new Date(`${o.night}T12:00:00Z`).getUTCDay(); return o.night === o.hoy ? { es: "esta noche", en: "tonight" } : { es: `el ${diaNoche(d, true)}`, en: diaNoche(d, false) }; };
async function avisarCliente(numero: string, tpl: string, extra: Record<string, string | Bi> = {}, unaVez?: string) {
  const o = await leerNocheComo({ sistema: "avisos-noche" }, "o.number = $1", [numero]);
  if (!o) return;
  const { avisar } = await import("./avisos");
  await avisar(o.uid, tpl, { negocio: o.negocio, noche: nocheL(o), hora: hNoche(Number(o.det.arrive)), guarda: String(o.det.hold ?? await valor("noche_mesa_guardada_min")), dev: "", dep: "", puerta: "", dinero: "", ...extra }, { href: `/noche/${numero}`, ref: ["night", numero], ...(unaVez ? { unaVez } : {}) });
}
/* 25 nov (LAUNCH «el dinero dice lo que pasó» e) · Cada valor del aviso al negocio en los dos idiomas: avisos › avisar pone el del dueño que lo recibe
   (antes el servicio, las personas y el día salían en español también en un aviso en inglés). Guardián avisoNegUnIdioma. */
const bi = (x: unknown, otro = ""): Bi | string => { const b = x as Bi | null | undefined; return b?.es ? { es: b.es, en: b.en || b.es } : otro; };
async function avisarNeg(numero: string, tpl: string, extra: VarsNegocio = {}) {
  const o = await leerNocheComo({ sistema: "avisos-noche" }, "o.number = $1", [numero]);
  if (!o) return;
  const { avisarNegocio } = await import("./avisos");
  const noche = nocheL(o);
  await avisarNegocio(o.biz, tpl, { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, noche, hora: hNoche(Number(o.det.arrive)), servicio: bi(o.det.svc), personas: { es: `${o.pax} ${o.pax === 1 ? "persona" : "personas"}`, en: `${o.pax} ${o.pax === 1 ? "person" : "people"}` }, dep: "", min: "60", ...extra },
    { href: `/panel/${o.biz}/hoy?det=noche:${numero}`, ref: ["night", numero] });
}
/* La mesa como se copió al enviar, para las cuentas de lib/noche-comun.ts. Una por hora guarda su precio en hr_cents; las de antes no lo tienen y lo dicen (nunca «Sin mínimo»). */
export const mesaDe = (det: Record<string, unknown>, pax: number): MesaCuenta => ({ gratis: det.gratis === true, hr: det.hr === true, cents: det.hr === true ? (det.hr_cents == null ? null : Number(det.hr_cents)) : det.min_cents == null ? null : Number(det.min_cents),
  cover: Number(det.cover_cents ?? 0), after: (det.after as MesaCuenta["after"]) ?? null, llega: det.arrive == null ? null : Number(det.arrive), ...(typeof det.cov === "boolean" ? { cov: det.cov } : {}), pax });
/* Lo que se paga en la puerta, como se copió al enviar (para el aviso y la pantalla). */
export function puertaTexto(det: Record<string, unknown>, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (det.k === "lista") {
    const p = Number(det.door_cents ?? 0), u = det.list_until == null ? null : Number(det.list_until);
    return `${p ? E2(`${usdN(p)} por persona`, `${usdN(p)} per person`) : E2("Gratis", "Free")}${u != null ? E2(` antes de las ${hNoche(u)}`, ` before ${hNoche(u)}`) : ""}`;
  }
  return mesaPuertaL(mesaDe(det, 1), es);
}
export async function avisarNocheNueva(numero: string) {
  const o = await leerNocheComo({ sistema: "avisos-noche" }, "o.number = $1", [numero]);
  if (!o) return;
  if (o.det.k === "lista") await avisarCliente(numero, "noche_lista", { puerta: { es: `${puertaTexto(o.det, true)}.`, en: `${puertaTexto(o.det, false)}.` } });
  else await avisarNeg(numero, "biz_noche_mesa", { dep: soloCobros(o.dep ? { es: ` Depósito ${usdN(o.dep)} retenido.`, en: ` ${usdN(o.dep)} deposit held.` } : "") });
}
async function ev(c: PoolClient, op: string, kind: string, actor: "user" | "member" | "system", actorId: string | null, note?: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);
}
type ResN = { ok: true } | { ok: false; msg: Bi };
const lock = (c: PoolClient, o: Pick<Op, "biz" | "night" | "det">) => c.query(`select pg_advisory_xact_lock(hashtext('noche:' || $1 || ':' || $2 || ':' || $3))`, [o.biz, o.night, String(o.det.item)]);

/* D4 · Lo que pasó con el depósito al confirmar, leído del cobro después de intentarlo (nunca lo que se pidió): cobrado con su monto real, retenido todavía, o que no se pudo. */
export type CobroMesa = "cobrado" | "retenido" | "nosepudo";
async function cobroDicho(o: Op): Promise<{ cobro?: CobroMesa; cliente: Bi; local: import("./cobro-dicho").BiEquipo }> {
  const nada: Bi = { es: "", en: "" };
  if (!(o.dep > 0)) return { cliente: nada, local: { ...nada, sin: nada } };
  const p = await txAcceso({ sistema: "avisos-noche" }, async (c) => (await c.query<{ st: string; cents: number; codigo: string | null }>(
    `select status as st, amount_cents as cents, failure_code as codigo from payments where operation_id = $1::bigint and kind = 'deposit'`, [o.id])).rows[0]);
  if (p?.st === "captured") return { cobro: "cobrado", cliente: { es: ` Depósito de ${usdN(p.cents)} cobrado; se descuenta de tu cuenta.`, en: ` ${usdN(p.cents)} deposit charged; it comes off your bill.` },
    local: { es: ` Se cobró su depósito de ${usdN(p.cents)}.`, en: ` Their ${usdN(p.cents)} deposit was charged.`, sin: { es: " El cobro ya está confirmado.", en: " The payment is confirmed." } } };
  const { CAPTURA_TERMINAL } = await import("./cobros");
  if (p?.st === "held" && !CAPTURA_TERMINAL.has(p.codigo ?? "")) return { cobro: "retenido", cliente: { es: ` Tu depósito de ${usdN(p.cents)} sigue retenido: todavía no se cobró.`, en: ` Your ${usdN(p.cents)} deposit is still held: it has not been charged yet.` },
    local: { es: ` Su depósito de ${usdN(p.cents)} sigue retenido: todavía no se cobró.`, en: ` Their ${usdN(p.cents)} deposit is still held: it has not been charged yet.`, sin: { es: " El cobro todavía no está confirmado.", en: " The payment is not confirmed yet." } } };
  return { cobro: "nosepudo", cliente: { es: " Tu depósito no se pudo cobrar: tu mesa sigue confirmada.", en: " Your deposit could not be charged: your table is still confirmed." },
    local: { es: " Su depósito no se pudo cobrar: la mesa sigue confirmada.", en: " Their deposit could not be charged: the table is still confirmed.", sin: { es: " La mesa sigue confirmada. El cobro no está confirmado: avísale a quien lleva los cobros.", en: " The table is still confirmed. The payment is not confirmed: tell whoever handles payments." } } };
}

/* S-46 · El negocio y el artículo, bloqueados en este orden y antes que la reserva, y leídos otra vez: null si los dos siguen vigentes. `op` es la solicitud ya hecha (DE_LA_OPERACION). */
async function sinVigencia(c: PoolClient, negocio: string, item: string, op: string | null = null): Promise<"negocio" | "articulo" | null> {
  const b = (await c.query<{ off: Record<string, unknown> | null }>(`select modules_off as off from businesses where id = $1 and status = 'active' for share`, [negocio])).rows[0];
  if (!b) return "negocio";
  if (enPausa(b.off)) return "articulo";
  if (!ID.test(item)) return "articulo";
  return (await servicio(c, negocio, item, op, true)) ? null : "articulo";
}

/* ── El local responde una mesa (Panel › Hoy · detalle): Confirmar · Otra hora · No hay mesa ── */
export type PasoMesa = "confirmar" | "otra" | "nohay";
export async function responderMesa(negocio: string, numero: string, paso: PasoMesa, actorId: string, alt?: number): Promise<ResN & { soltada?: SoltadaVista; cobro?: CobroMesa }> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  await vencerNoche({ negocio, numero });
  const o0 = await leerNocheComo({ negocio }, "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o0 || o0.det.k === "lista") return no("Esa reserva no existe.", "That booking does not exist.");
  let despues: (() => Promise<void>) | null = null, soltada: SoltadaVista | undefined, cobro: CobroMesa | undefined;
  const r = await tx(async (c): Promise<ResN> => {
    await lock(c, o0);
    await ponerAcceso(c, { negocio });
    const falta = paso === "nohay" ? null : await sinVigencia(c, negocio, String(o0.det.item), o0.id); // S-46
    const o = await leerNoche(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Esa reserva no existe.", "That booking does not exist.");
    // 9v (quinta tanda) · «se liberó» solo si ya no está retenido; si la pasarela no lo soltó todavía, se dice así.
    if (o.status !== "pending") return o.status === "expired" ? (o.pay === "held" ? no("Pasó el tiempo para responder: la solicitud venció. La retención del depósito todavía no se soltó: se sigue soltando sola.", "The time to reply passed: the request expired. The deposit hold has not come off yet: it keeps being released automatically.") : no("Pasó el tiempo para responder: la solicitud venció y se liberó el depósito.", "The time to reply passed: the request expired and the deposit was released.")) : no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");
    if (falta === "negocio") return { ok: false, msg: textoParte("negocio", "negocio") };
    if (falta) return no("Esta mesa no se puede confirmar ahora: no está disponible en tu página. Responde «No hay mesa» o escríbenos en Soporte.", "This table cannot be confirmed right now: it is not available on your page. Answer “No table” or write to us in Support.");
    if (paso === "nohay") {
      await c.query(`update operations set status = 'declined', answered_at = now(), respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "night_no", "member", actorId);
      // 9v (quinta tanda) · Lo que de verdad pasó con la retención (soltarRetencion: la que no se soltó alerta hold_stuck al equipo); nunca «Se liberó» sin mirar.
      despues = async () => {
        const s = await soltarRetencion(o.id, { es: "No hay mesa (el local)", en: "No table (the venue)" }); soltada = vistaSoltada(s);
        await avisarCliente(numero, "noche_no", { dev: o.dep ? soltadaO(s, { es: ` Se liberó tu depósito de ${usdN(o.dep)}.`, en: ` Your ${usdN(o.dep)} deposit was released.` }) : { es: " No se cobró nada.", en: " Nothing was charged." } });
      };
      return { ok: true };
    }
    if (paso === "confirmar" && o.dep > 0 && o.pay !== "held") return no("El depósito de esta solicitud ya no está retenido. Usa «No hay mesa»: el cliente puede pedirla otra vez.", "This request's deposit is no longer held. Use “No table”: the client can request again.");
    if (paso === "otra" && !(await contexto(c, negocio))) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE
    if (paso === "otra") {
      const x = (await contexto(c, negocio))!, s = await servicio(c, negocio, String(o.det.item), o.id);
      const N = s ? (await noches(c, x, s)).find((n) => n.fecha === o.night) : null;
      const m = Math.floor(Number(alt));
      if (!N || !N.slots.includes(m)) return no("Elige la otra hora.", "Pick the other time.");
      if (m === Number(o.det.arrive)) return no("Esa es la misma hora que pidieron.", "That is the same time they asked for.");
      await c.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
                     values ($1::bigint, 'time', $2::jsonb, $3, 'business', least(now() + interval '30 minutes', ($4::date + time '12:00' + make_interval(mins => $5::int - 15)) at time zone $6))`,
        [o.id, JSON.stringify({ m }), actorId, o.night, m, o.tz]);
      await c.query(`update operations set status = 'change_proposed', answered_at = now(), respond_by = least(now() + interval '30 minutes', ($2::date + time '12:00' + make_interval(mins => $3::int - 15)) at time zone $4), updated_at = now() where id = $1::bigint`, [o.id, o.night, m, o.tz]);
      await ev(c, o.id, "night_alt", "member", actorId, { es: `Propusiste las ${hNoche(m)}`, en: `You proposed ${hNoche(m)}` });
      // 25 nov (regla 13) · «No me sirve» solo suelta la retención: el aviso lo dice si hay algo retenido ({dinero}, 0224), nunca «se libera tu depósito» sin depósito.
      despues = async () => { await avisarCliente(numero, "noche_alt", { alt: hNoche(m), dinero: pideSoltarSi("sirve", { st: o.pay, monto: o.amount ?? o.dep }, usdN) }); };
      return { ok: true };
    }
    const cut = corteAlConfirmar(Number(o.det.cut ?? corteMin(Number(o.det.arrive), await valor("noche_corte_min"))), o.nowN, Number(o.det.arrive));
    await c.query(`update operations set status = 'confirmed', answered_at = now(), confirmed_at = now(), respond_by = null, details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ cut })]);
    if (o.dep) await porDecir(c, o.id);
    await ev(c, o.id, "night_ok", "member", actorId);
    despues = async () => {
      const dice = async () => {
        const x = await cobroDicho(o); cobro = x.cobro;
        const gratis: Bi = o.dep && o.nowN < cut ? { es: ` Cancelas gratis antes de las ${hNoche(cut)} de esa noche.`, en: ` Cancel free before ${hNoche(cut)} that night.` } : { es: "", en: "" };
        await avisarCliente(numero, "noche_ok", { dep: { es: `${x.cliente.es}${gratis.es}`, en: `${x.cliente.en}${gratis.en}` } }); };
      await (o.dep ? cobrarYDecir(o.id, () => cobrarOperacion(o.id), dice) : dice()); // lo que quede por decir (se cobró después, o ya no se puede), a los dos: cobro-dicho.ts
    };
    return { ok: true };
  }).catch(sinParte("negocio")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok ? { ok: true, ...(soltada ? { soltada } : {}), ...(cobro ? { cobro } : {}) } : r;
}

/* Lo que se paga con la otra hora que proponen: la pantalla lo enseña y lo manda al aceptar (S-48). */
export type VistaAlt = VistoNoche & { m: number; puerta: Bi };
export const vistaAlt = (det: Record<string, unknown>, pax: number, dep: number, m: number): VistaAlt => { const x: MesaCuenta = { ...mesaDe(det, pax), llega: m }; return { ...montosNoche(x, dep), m, puerta: { es: mesaPuertaL(x, true), en: mesaPuertaL(x, false) } }; };

/* ── El cliente: salir de la lista / cancelar, aceptar la otra hora o «No me sirve» ── */
export type QueNoche = "cancelar" | "aceptar" | "nogracias";
export async function nocheCliente(userId: string, numero: string, que: QueNoche, visto?: unknown): Promise<ResN & { cargo?: number; mesa?: VistaAlt; quedo?: boolean; soltada?: SoltadaVista }> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  await vencerNoche({ userId, numero });
  const o0 = await leerNocheComo({ usuario: userId }, "o.user_id = $1 and o.number = $2", [userId, numero]);
  if (!o0) return no("Esa reserva no existe.", "That booking does not exist.");
  let despues: (() => Promise<void>) | null = null, quedo = false, soltada: SoltadaVista | undefined;
  let dice: { cargo?: number; mesa?: VistaAlt } = {};
  const r = await tx(async (c): Promise<ResN> => {
    await lock(c, o0);
    await ponerAcceso(c, { usuario: userId });
    const falta = que === "aceptar" ? await sinVigencia(c, o0.biz, String(o0.det.item), o0.id) : null; // S-46
    const o = await leerNoche(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o) return no("Esa reserva no existe.", "That booking does not exist.");
    const ya = no("Esta reserva ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    const lista = o.det.k === "lista";
    if (que === "cancelar") {
      if (!VIVAS.includes(o.status)) return ya;
      if (yaEntro(o)) return no("Ya entraste esta noche.", "You already got in tonight."); // también la mesa: el depósito va a su cuenta. Si el local se equivocó, lo deshace
      // El corte se mide con la hora real de esa noche (nunca la fija del prototipo, Preguntas #14).
      const conf = o.status === "confirmed", aTiempo = lista || !conf || o.nowN < Number(o.det.cut ?? 360) || (await negocioSeFue(c, o.biz)); // Decisión DE · si el local ya no da servicio, todo vuelve
      const pierde = conf && !aTiempo && o.dep > 0 && (o.pay === "captured" || o.pay === "partially_refunded");
      // Lo que se queda es lo que queda del depósito (una devolución parcial previa ya salió: queda = lo cobrado menos lo devuelto).
      const queda = Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0));
      // S-62 · La hoja mandó lo que dijo que se pierde: si ahora cuesta más, o no llegó, no se cancela nada y se enseña el costo de ahora.
      const cargo = pierdeAlCancelar({ lista, confirmada: conf, ahora: o.nowN, corte: Number(o.det.cut ?? 360), cobrado: pierde, queda });
      const k = cargoVisto(visto, cargo);
      if (!k.vale) { dice = { cargo: k.cargo }; return no(k.msg.es, k.msg.en); }
      quedo = pierde;
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = $2, respond_by = null, details = details || $3::jsonb, updated_at = now() where id = $1::bigint`,
        [o.id, lista ? "salio" : conf ? (aTiempo ? "a_tiempo" : "tarde") : "solicitud", JSON.stringify({ perdio: pierde })]);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await ev(c, o.id, pierde ? "night_cx_kept" : "night_cx", "user", userId, pierde ? { es: "Canceló después del corte: el depósito se queda con el local", en: "Cancelled after the cutoff: the venue keeps the deposit" } : undefined);
      // Seguridad · S-126 · Sin costo: todo vuelve, y queda escrito aquí mismo (lib/devolucion-sola.ts lo termina aunque ahora no se pueda). La lista no lleva dinero.
      const vuelve = !pierde && !lista;
      if (vuelve) await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "Cancelación antes del corte", en: "Cancelled before the cutoff" }, por: "policy", actorId: userId });
      // 9v (cuarta tanda) · Lo que de verdad pasó con el depósito (saldar: hecha · en camino · fallida, que alerta al equipo · liberada · retenida ·
      // nada), en el aviso ({dinero}); nunca «Te devolvemos» sin mirar.
      // 9v (quinta tanda) · Al local también lo que pasó (dineroAlNegocio, {dinero} de biz_noche_cx: 0222), nunca «Se le devuelve» con lo decidido.
      despues = async () => {
        const d = vuelve ? (await saldar(llaveSalida(numero)))[0] ?? null : null;
        soltada = vistaSoltada(d); // 26 nov (LAUNCH (2)) · la pantalla dice la retención que no se soltó o que ya estaba cobrada (notaAlSoltar)
        await avisarCliente(numero, "noche_cx", { dinero: dineroAlCancelarCliente(d, lista ? { es: "Saliste de la lista.", en: "You left the list." }
          : pierde ? (queda === o.dep ? { es: `El depósito de ${usdN(queda)} se quedó con ${o.negocio}.`, en: `The ${usdN(queda)} deposit stayed with ${o.negocio}.` }
            : { es: `Lo que quedaba del depósito (${usdN(queda)}) se quedó con ${o.negocio}.`, en: `What was left of the deposit (${usdN(queda)}) stayed with ${o.negocio}.` }) : undefined) });
        if (!lista) await avisarNeg(numero, "biz_noche_cx", { dinero: soloCobros(pierde ? (queda === o.dep ? { es: ` El depósito de ${usdN(queda)} se queda contigo.`, en: ` The ${usdN(queda)} deposit stays with you.` }
          : { es: ` Lo que quedaba del depósito (${usdN(queda)}) se queda contigo.`, en: ` What was left of the deposit (${usdN(queda)}) stays with you.` }) : dineroAlNegocio(d ?? { e: "nada", monto: 0 })) });
        if (vuelve) await dicho(llaveSalida(numero));
      };
      return { ok: true };
    }
    if (o.status !== "change_proposed") return ya;
    const p = (await c.query<{ id: string; m: number }>(`select id::text, (proposed->>'m')::int as m from change_proposals where operation_id = $1::bigint and side = 'business' and status = 'open' order by change_proposals.id desc limit 1`, [o.id])).rows[0];
    if (!p) return ya;
    if (que === "nogracias") {
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'alt_no', respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "alt_declined", "user", userId);
      await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "No le sirvió la otra hora (el cliente)", en: "The other time did not work (the client)" }, por: "policy", actorId: userId }); // S-126
      despues = async () => {
        const L = await saldar(llaveSalida(numero)); soltada = vistaSoltada(L[0]) ?? vistaDevuelta(L[0]);
        const cli = await avisarSuDinero(llaveSalida(numero), L);
        await avisarNeg(numero, "biz_noche_alt_no", { dinero: soloCobros(L.length ? dineroNegocio(L) : "") });
        if (cli) await dicho(llaveSalida(numero));
      };
      return { ok: true };
    }
    if (falta) return no("Esa mesa ya no se puede confirmar. Elige «No me sirve» y pide otra.", "That table can no longer be confirmed. Choose “Doesn’t work” and request another one.");
    if (o.dep > 0 && o.pay !== "held") return no("Tu depósito ya no está retenido. Elige «No me sirve» y pide la mesa otra vez.", "Your deposit is no longer held. Choose “Doesn’t work” and request the table again.");
    // S-48 · Otra hora no cambia el depósito, pero sí puede cambiar el cover de la puerta (el de «después de»): se acepta la hora y lo que la pantalla enseñó, no otra propuesta.
    const nueva = vistaAlt(o.det, o.pax, o.dep, p.m), f = (visto && typeof visto === "object" ? visto : {}) as Partial<VistaAlt>;
    const v = montoVisto(f, { total: nueva.total, deposito: nueva.deposito }), w = montoVisto({ total: f.cover }, { total: nueva.cover });
    if (!v.vale || !w.vale || f.m !== p.m) { dice = { mesa: nueva }; return no(`Revisa antes de aceptar: te proponen las ${hNoche(p.m)}. ${nueva.puerta.es}. Todavía no se confirmó nada.${visto ? "" : " Si vuelve a salir, actualiza la pantalla."}`, `Check before you accept: they propose ${hNoche(p.m)}. ${nueva.puerta.en}. Nothing has been confirmed yet.${visto ? "" : " If this shows up again, refresh the screen."}`); }
    await c.query(`update operations set status = 'confirmed', scheduled_at = ($2::date + time '12:00' + make_interval(mins => $3::int)) at time zone $4, details = details || $5::jsonb, confirmed_at = now(), respond_by = null, updated_at = now() where id = $1::bigint`,
      [o.id, o.night, p.m, o.tz, JSON.stringify({ arrive: p.m, cut: corteAlConfirmar(corteMin(p.m, await valor("noche_corte_min")), o.nowN, p.m) })]);
    if (o.dep) await porDecir(c, o.id);
    await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
    await ev(c, o.id, "alt_accepted", "user", userId);
    despues = async () => {
      const dice = async () => avisarNeg(numero, "biz_noche_alt_ok_dinero", { hora: hNoche(p.m), dinero: (await cobroDicho(o)).local });
      await (o.dep ? cobrarYDecir(o.id, () => cobrarOperacion(o.id), dice) : dice());
    };
    return { ok: true };
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok ? { ok: true, quedo, ...(soltada ? { soltada } : {}) } : { ...r, ...dice };
}

/* ── El local cancela una mesa (motivo obligatorio; devolución completa siempre) ── */
export async function cancelarNocheNegocio(negocio: string, numero: string, motivo: string, actorId: string, pagar: boolean): Promise<ResN & { devolucion?: DevCuenta }> {
  const mot = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 200);
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  if (mot.length < 4) return no("Escribe el motivo: el cliente lo ve.", "Write the reason: the client sees it.");
  const o0 = await leerNocheComo({ negocio }, "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o0) return no("Esa reserva no existe.", "That booking does not exist.");
  let devolucion = sinDevoluciones();
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResN> => {
    await lock(c, o0);
    await ponerAcceso(c, { negocio });
    const o = await leerNoche(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed" || o.det.in_n || o.det.llego) return no("Esta reserva ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    const sinPermiso = faltaCobros(o, pagar); if (sinPermiso) return sinPermiso;
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'negocio', details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ motivoNeg: mot })]);
    await ev(c, o.id, "night_biz_cx", "member", actorId, { es: `Canceló el local: ${mot}`, en: `Cancelled by the venue: ${mot}` });
    // 4ne: una mesa confirmada que el local cancela cuenta para «Mesas no respetadas».
    if (o.det.k !== "lista") await vigilarNoche(c, negocio, "mesa");
    // 9v · Lo que de verdad pasó con el depósito (devolverAlCancelar: hecha · en camino · fallida, que alerta al equipo · liberada · nada), en el aviso
    // ({dinero}) y en lo que ve el local; nunca «Te devolvemos todo» sin mirar.
    despues = async () => {
      const d = await devolverAlCancelar(o, { actorId, motivo: "El local canceló", idem: `nbx-${numero}` });
      devolucion = contar(devolucion, d);
      await avisarCliente(numero, "noche_biz_cx", { motivo: mot, dinero: dineroAlCancelar(d) });
    };
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok ? { ok: true, devolucion } : r;
}

/* ── La puerta: la lista entra (cuántos de cuántos) y la mesa llegó / no llegó / no entró sin identificación ── */
export type MarcaMesa = "llegaron" | "nollegaron" | "noid";
export async function marcarNoche(negocio: string, numero: string, que: MarcaMesa | "entraron", actorId: string, n?: number): Promise<ResN> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResN> => {
    await ponerAcceso(c, { negocio });
    const o = await leerNoche(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed") return no("Esta reserva ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    if (o.night !== o.hoy) return no("Esto se marca la noche de la reserva.", "This is marked on the night of the booking.");
    const lista = o.det.k === "lista";
    if (que === "entraron") {
      const k = Math.floor(Number(n));
      if (!(k >= 0 && k <= o.pax)) return no(`Entre 0 y ${o.pax}.`, `Between 0 and ${o.pax}.`);
      if (!lista && k === 0 && yaEntro(o)) return YA_ENTRO;
      if (!lista && k === 0 && o.det.deshecho) return DESHECHA;
      if (k > 0) {
        const h = await yaEsHora(c, { op: o.id, paso: PASO_ENTRADA, que: "hecho", cuando: await cuandoEntra(c, o) });
        if (!h.vale) return { ok: false, msg: h.msg };
        if (Number(o.det.in_n ?? 0) === k) return { ok: true }; // el segundo toque ya está guardado
      }
      await c.query(`update operations set details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ in_n: k, in_at: new Date().toISOString(), in_by: actorId, ...(lista ? {} : { llego: k > 0 }) })]);
      await ev(c, o.id, "night_in", "member", actorId, { es: `Entraron ${k} de ${o.pax}`, en: `${k} of ${o.pax} got in` });
      return { ok: true };
    }
    if (lista) return no("Para la lista, marca cuántos entraron.", "For the list, mark how many got in.");
    if (que === "llegaron") {
      const h = await yaEsHora(c, { op: o.id, paso: PASO_ENTRADA, que: "hecho", cuando: await cuandoEntra(c, o) });
      if (!h.vale) return { ok: false, msg: h.msg };
      if (o.det.llego === true && Number(o.det.in_n ?? 0) >= o.pax) return { ok: true }; // el segundo toque ya está guardado
      await c.query(`update operations set details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ llego: true, in_n: o.pax, in_at: new Date().toISOString(), in_by: actorId })]);
      await ev(c, o.id, "night_in", "member", actorId);
      return { ok: true };
    }
    // Cerrar la mesa en la puerta: nunca una que ya entró, y a su hora con el reloj del servidor. «Sin identificación», desde la hora de llegada; «No llegaron»,
    // desde que se acaba lo que se guarda la mesa. Guardián puertaASuHora.
    if (yaEntro(o)) return YA_ENTRO;
    const desde = desdeCuandoSeCierra(que, Number(o.det.arrive), Number(o.det.hold ?? await valor("noche_mesa_guardada_min")));
    if (!(o.nowN >= desde)) return que === "noid" ? no(`Eso se marca desde las ${hNoche(desde)}, su hora de llegada.`, `That is marked from ${hNoche(desde)}, their arrival time.`)
      : no(`Su mesa se guarda hasta las ${hNoche(desde)}.`, `Their table is held until ${hNoche(desde)}.`);
    // S-70 · Y nunca antes de la hora del lugar (la noche del cambio de hora, la cuenta en minutos de reloj no basta).
    const h = await yaEsHora(c, { op: o.id, paso: que, que: "falto", cuando: await cuandoEntra(c, o) });
    if (!h.vale) return { ok: false, msg: h.msg };
    if (o.det.deshecho) return DESHECHA;
    await c.query(`update operations set status = 'done', status_detail = $2, done_at = now(), door_code = null, updated_at = now() where id = $1::bigint`, [o.id, que]);
    await ev(c, o.id, que === "noid" ? "night_noid" : "night_noshow", "member", actorId);
    // 4ne: «sin identificación» con depósito cuenta para la cola «Sin identificación».
    if (que === "noid" && o.dep) await vigilarNoche(c, negocio, "noid");
    // El cliente lo sabe en el momento, con lo que pasó con su depósito y por dónde reclamar. Solo avisa la pasada que la cierra.
    despues = async () => { await avisarCliente(numero, que === "noid" ? "noche_noid" : "noche_nollego", { dinero: await depositoAlCerrar(o) }); };
    return { ok: true };
  });
  // La mesa ya quedó cerrada: un aviso que falla se anota, no le dice al local que no se guardó.
  if (r.ok && despues) await (despues as () => Promise<void>)().catch((e) => console.error("[noche] aviso de la puerta", numero, e instanceof Error ? e.message : e));
  return r;
}
const YA_ENTRO = no("Ya marcaste que llegaron. Si hubo un problema, usa Ayuda.", "You already marked that they arrived. If there was a problem, use Help.");
const yaEntro = (o: Pick<Op, "det">) => o.det.llego === true || Number(o.det.in_n ?? 0) > 0;
/* Una llegada que se deshizo no se vuelve «no llegaron» con otro toque: sin marcar, a las 6 AM se cierra sola y, con depósito, se les pregunta a los dos (DUDA_SQL). */
const DESHECHA = no("Marcaste que llegaron y lo deshiciste. Si no vienen, déjala así: a las 6 AM se cierra sola y, si hay depósito, les preguntamos a ti y al cliente.", "You marked that they arrived and undid it. If they do not come, leave it as it is: at 6 AM it closes on its own and, if there is a deposit, we ask you and the customer.");

/* ── Seguridad · S-70 · Cuándo se marca la entrada (lib/ya-es-hora.ts) ──
   Un solo paso para «Llegaron», «Entraron n» y la app Puerta: es el mismo acto, y el sí del cliente vale para cualquiera de los tres.
   La mesa: su hora de llegada. La lista: desde que el local abre esa noche (o su hora, si es antes): la lista vale hasta list_until y la hora que dijeron es aproximada; medir desde ella
   dejaría afuera a quien llega temprano a una lista que ya vale. Los minutos van desde el mediodía de la noche (12:30 AM = 750): + 720 para contarlos desde su medianoche. */
const PASO_ENTRADA = "entrada";
async function abreEsaNoche(c: Q, negocio: string, noche: string): Promise<number | null> {
  const H = (await c.query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and coalesce(module, '') = ''`, [negocio])).rows;
  const r = rangosDia(H, await diasEspeciales(c, negocio, noche, 1), noche)[0];
  return r ? Math.max(0, hm(r[0]) - 720) : null;
}
const entraDesde = (k: unknown, llega: number, abre: number | null) => (k === "lista" && abre != null ? Math.min(llega, abre) : llega);
async function cuandoEntra(c: Q, o: Pick<Op, "biz" | "night" | "det">): Promise<Cuando> {
  return { ymd: o.night, m: 720 + entraDesde(o.det.k, Number(o.det.arrive), o.det.k === "lista" ? await abreEsaNoche(c, o.biz, o.night) : null) };
}
/* Lo mismo para una lista de filas, sin preguntar por cada una: desde qué minuto se marca (null: ya se puede). Solo pinta; al tocar decide yaEsHora. */
const CON_SI = `exists (select 1 from early_requests e where e.operation_id = o.id and e.step = '${PASO_ENTRADA}' and e.status = 'accepted') as "conSi"`;
const desdeFila = (z: { k: string; llega: number; conSi: boolean }, abre: number | null, antes: number, ahora: number): number | null => {
  const d = Math.max(-720, entraDesde(z.k, z.llega, abre) - antes);
  return z.conSi || ahora >= d ? null : d;
};
const VIEJA = no("Esta reserva ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");

/* El local deshace «Llegaron» o «Entraron»: la reserva vuelve a como estaba, mientras la noche sigue abierta. Marcar la entrada no mueve el depósito, así que deshacerla tampoco:
   vuelve a valer lo de siempre (cancelar la mesa lo devuelve; sin marcar, se les pregunta a los dos). */
export async function deshacerEntrada(negocio: string, numero: string, actorId: string): Promise<ResN> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  return tx(async (c): Promise<ResN> => {
    await ponerAcceso(c, { negocio });
    const o = await leerNoche(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed" || !yaEntro(o)) return VIEJA;
    if (o.night !== o.hoy) return no("Esa noche ya se cerró. Si hubo un problema, usa Ayuda.", "That night is already closed. If there was a problem, use Help.");
    const n = Number(o.det.in_n ?? 0);
    await c.query(`update operations set details = (details - '{in_n,in_at,in_by,llego}'::text[]) || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ deshecho: { n, at: new Date().toISOString(), by: actorId } })]);
    await ev(c, o.id, "night_in_undo", "member", actorId, { es: `El local deshizo la llegada (decía ${n} de ${o.pax})`, en: `The venue undid the arrival (it said ${n} of ${o.pax})` });
    return { ok: true };
  });
}

/* Antes de su momento: el local lo propone y el cliente contesta en su reserva. Lo que lee dice qué cambia para él. */
function detalleAdelanto(o: Op): Bi {
  const h = hNoche(Number(o.det.arrive)), queda = Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0));
  if (o.det.k === "lista") return { es: `Te anotaste para las ${h}. Con tu sí pueden marcar ya que entraste, y después no puedes salirte de la lista. No se cobra nada. Di que sí solo si ya estás ahí.`,
    en: `You signed up for ${h}. With your yes they can mark now that you got in, and after that you cannot leave the list. Nothing is charged. Say yes only if you are already there.` };
  const d = o.dep > 0 && queda > 0 && o.pay !== "released" && o.pay !== "refunded";
  return { es: `Tu mesa es a las ${h}. Con tu sí pueden marcar ya que llegaste y consta que fuiste${d ? `: tu depósito de ${usdN(queda)} es para tu cuenta en el local y no se te devuelve por no ir` : ""}. Di que sí solo si ya estás ahí.`,
    en: `Your table is at ${h}. With your yes they can mark now that you arrived, and it is recorded that you went${d ? `: your ${usdN(queda)} deposit goes toward your bill at the venue and is not refunded for not going` : ""}. Say yes only if you are already there.` };
}
export async function proponerEntrada(negocio: string, numero: string, actorId: string): Promise<ResN> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  let detalle: Bi | null = null;
  const r = await tx(async (c): Promise<ResN> => {
    await ponerAcceso(c, { negocio });
    const o = await leerNoche(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed" || yaEntro(o)) return VIEJA;
    if (o.night !== o.hoy) return no("Esto se pide la noche de la reserva.", "This is asked on the night of the booking.");
    const d = detalleAdelanto(o), p = await proponerAdelanto(c, { op: o.id, paso: PASO_ENTRADA, que: "hecho", cuando: await cuandoEntra(c, o), detalle: d, actorId });
    if (!p.ok) return p;
    await ev(c, o.id, "night_early_ask", "member", actorId);
    detalle = d;
    return { ok: true };
  });
  if (r.ok && detalle) await avisarCliente(numero, "adelanto_pide", { detalle }).catch((e) => console.error("[noche] aviso de adelantar", numero, e instanceof Error ? e.message : e));
  return r;
}
/* El pedido abierto vale solo para la hora que tiene hoy la reserva: si cambió, es viejo y no se enseña ni se contesta. */
async function pedidoVigente(c: Q, o: Pick<Op, "id" | "biz" | "night" | "det">, id: string): Promise<boolean> {
  if (!ID.test(id)) return false;
  const q = await cuandoEntra(c, o);
  return !!(await c.query(`select 1 from early_requests e join operations o on o.id = e.operation_id join cities ci on ci.id = o.city_id
      where e.id = $1::bigint and e.operation_id = $2::bigint and e.step = $3 and e.status = 'open' and e.starts_at = inicio_de($4::date, $5::int, ci.timezone)`, [id, o.id, PASO_ENTRADA, q.ymd, q.m])).rowCount;
}
export async function contestarEntrada(userId: string, numero: string, id: string, si: boolean): Promise<ResN> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  if (typeof si !== "boolean") return no("Elige sí o no.", "Choose yes or no.");
  const r = await tx(async (c): Promise<ResN> => {
    await ponerAcceso(c, { usuario: userId });
    const o = await leerNoche(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o) return no("Esa reserva no existe.", "That booking does not exist.");
    const viva = o.status === "confirmed" && o.night === o.hoy && !yaEntro(o) && await pedidoVigente(c, o, id);
    const x = await contestarAdelanto(c, { id, op: o.id, userId, si, viva, cuando: await cuandoEntra(c, o) });
    if (!x.ok) return x;
    await ev(c, o.id, si ? "night_early_yes" : "night_early_no", "user", userId);
    return { ok: true };
  });
  if (r.ok) await avisarNeg(numero, si ? "biz_adelanto_si" : "biz_adelanto_no", { num: numero }).catch((e) => console.error("[noche] aviso de la respuesta", numero, e instanceof Error ? e.message : e));
  return r;
}
/* Minutos desde el mediodía de esa noche (la misma cuenta que nowN: cruza la medianoche sola). */
export const desdeCuandoSeCierra = (que: "nollegaron" | "noid", llega: number, guarda: number) => (que === "noid" ? llega : llega + guarda);
/* Lo que de verdad pasó con el depósito de una mesa cerrada en la puerta: lo cobrado menos lo devuelto y lo que ya va en camino de vuelta. Lo retenido no es
   un cobro, y una retención que la pasarela ya no deja cobrar (CAPTURA_TERMINAL) ni se cobró ni se va a cobrar. */
async function depositoAlCerrar(o: Op): Promise<Bi> {
  if (!(o.dep > 0)) return { es: "", en: "" };
  const p = await txAcceso({ sistema: "avisos-noche" }, async (c) => (await c.query<{ st: string; cents: number; dev: number; codigo: string | null }>(
    `select p.status as st, p.amount_cents as cents, p.failure_code as codigo,
            cobro_devuelto(p.id) as dev
       from payments p where p.operation_id = $1::bigint and p.kind = 'deposit'`, [o.id])).rows[0]);
  if (p?.st === "captured" || p?.st === "partially_refunded") {
    const queda = p.cents - p.dev;
    if (queda > 0) return { es: ` El depósito de ${usdN(queda)} se quedó con el local.`, en: ` The venue kept the ${usdN(queda)} deposit.` };
  }
  if (p?.st === "held") {
    const { CAPTURA_TERMINAL } = await import("./cobros");
    if (CAPTURA_TERMINAL.has(p.codigo ?? "")) return { es: " Tu depósito no se cobró.", en: " Your deposit was not charged." };
    return { es: ` El depósito de ${usdN(p.cents)} sigue retenido en tu tarjeta: todavía no se cobró.`, en: ` The ${usdN(p.cents)} deposit is still held on your card: it has not been charged yet.` };
  }
  return { es: "", en: "" };
}

/* ── 6g · La lista y las mesas de esta noche en To'Latino Puerta (fase4-noche L79: «en la Fase 6 la absorbe la app Puerta»). Este archivo
   sigue siendo el ÚNICO que lee el código de la puerta (guardián codigoPuerta): la puerta busca por nombre o por las 4 cifras que dice
   el cliente, y la respuesta nunca trae el código, el teléfono ni lo que se paga en el local (D1: la puerta no cobra). ── */
export type FilaListaPuerta = { numero: string; nombre: string; k: string; svc: Bi; pax: number; entraron: number; llega: string; desde: string | null };
export async function listaEnLaPuerta(negocio: string, q: string): Promise<FilaListaPuerta[]> {
  const x = await contexto(db(), negocio);
  if (!x) return [];
  const t = String(q ?? "").replace(/\s+/g, " ").trim().slice(0, 40), cod = /^\d{4}$/.test(t) ? t : null, nom = !cod && t.length >= 2 ? `%${t.toLowerCase().replace(/[%_\\]/g, "")}%` : null;
  const r = (await db().query<{ numero: string; fn: string | null; ln: string | null; k: string; svc: Bi; pax: number; entraron: number; llega: number; conSi: boolean }>(
    `select o.number as numero, u.first_name as fn, u.last_name as ln, o.details->>'k' as k, o.details->'svc' as svc, o.party_size as pax,
            case when o.status = 'done' then o.party_size else coalesce((o.details->>'in_n')::int, 0) end as entraron, (o.details->>'arrive')::int as llega, ${CON_SI}
       from operations o join users u on u.id = o.user_id
      where o.business_id = $1 and o.kind = 'night' and o.night_date = $2::date and o.status in ('confirmed', 'done') and coalesce(o.status_detail, '') not in ('nollegaron', 'noid')
        and ($3::text is null or o.door_code = $3) and ($4::text is null or unaccent(lower(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, ''))) like unaccent($4))
      order by (o.status = 'done' or coalesce((o.details->>'in_n')::int, 0) >= o.party_size), (o.details->>'arrive')::int, o.id limit 60`, [negocio, x.hoy, cod, nom])).rows;
  const abre = r.some((z) => z.k === "lista") ? await abreEsaNoche(db(), negocio, x.hoy) : null, antes = Number(await valor("antes_min_noche"));
  const desde = (z: (typeof r)[number]) => { const d = desdeFila(z, abre, antes, x.ahoraN); return d == null ? null : hNoche(d); };
  return r.map((z) => ({ numero: z.numero, nombre: [z.fn?.trim().split(" ")[0], z.ln ? `${z.ln.trim().slice(0, 1).toUpperCase()}.` : ""].filter(Boolean).join(" ") || "Cliente",
    k: z.k, svc: z.svc, pax: z.pax, entraron: Math.min(z.entraron, z.pax), llega: hNoche(z.llega), desde: desde(z) }));
}
/* 9b-1 · Una reserva ya terminada («done»: entró, o la noche se cerró) sale en la lista como completa: antes contaba solo in_n y la puerta
   ofrecía «Entró 1» en una mesa que ya había llegado; el servidor lo rechazaba («Esta reserva ya cambió…»). */
/* Entran k más de la lista o de la mesa (nunca más de los que son). Dentro de la transacción de la puerta (que registra el escaneo). */
export async function marcarLlegada(c: PoolClient, negocio: string, numero: string, k: number, actorId: string): Promise<{ ok: true; op: string; k: number; entraron: number; de: number } | { ok: false; msg: Bi }> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  if (!(await hayAcceso(c))) await ponerAcceso(c, { negocio });
  const o = await leerNoche(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
  if (!o || o.status !== "confirmed") return no("Esta reserva ya cambió o no es de esta noche.", "This booking changed or is not for tonight.");
  if (o.night !== o.hoy) return no("Esta reserva es de otra noche.", "This booking is for another night.");
  const ya = Math.min(Number(o.det.in_n ?? 0) || 0, o.pax), n = Math.max(0, Math.min(Math.floor(k), o.pax - ya));
  if (n > 0) {
    const h = await yaEsHora(c, { op: o.id, paso: PASO_ENTRADA, que: "hecho", cuando: await cuandoEntra(c, o) }); // S-70
    if (!h.vale) return { ok: false, msg: h.msg };
    await c.query(`update operations set details = details || $2::jsonb, updated_at = now() where id = $1::bigint`,
      [o.id, JSON.stringify({ in_n: ya + n, in_at: new Date().toISOString(), in_by: actorId, ...(o.det.k === "lista" ? {} : { llego: true }) })]);
    await ev(c, o.id, "night_in", "member", actorId, { es: `Entraron ${ya + n} de ${o.pax} (puerta)`, en: `${ya + n} of ${o.pax} got in (door)` });
  }
  return { ok: true, op: o.id, k: n, entraron: ya + n, de: o.pax };
}

/* ── El barrido (cada minuto): vence las mesas sin respuesta, la otra hora sin respuesta, y cierra la noche a las 6 AM ── */
export async function vencerNoche(f: { negocio?: string; userId?: string; numero?: string } = {}) {
  const w: string[] = [], a: unknown[] = [];
  if (f.negocio) { a.push(f.negocio); w.push(`o.business_id = $${a.length}`); }
  if (f.userId) { a.push(f.userId); w.push(`o.user_id = $${a.length}::uuid`); }
  if (f.numero) { a.push(f.numero); w.push(`o.number = $${a.length}`); }
  const y = w.length ? ` and ${w.join(" and ")}` : "";
  const vencidas = (await db().query<{ id: string; num: string; dep: number }>(
    `update operations o set status = 'expired', status_detail = 'sin_respuesta', door_code = null, updated_at = now() where o.kind = 'night' and o.status = 'pending' and o.respond_by < now()${y}
     returning o.id::text, o.number as num, o.deposit_cents as dep`, a)).rows;
  for (const v of vencidas) {
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'night_exp', 'system', $2::jsonb)`, [v.id, JSON.stringify({ es: "El local no contestó a tiempo", en: "The venue did not reply in time" })]);
    const s = await soltarRetencion(v.id, { es: "La mesa venció sin respuesta del local", en: "The table request expired without the venue replying" });
    await avisarCliente(v.num, "noche_exp", { dev: v.dep ? soltadaO(s, { es: ` Se liberó tu depósito de ${usdN(v.dep)}.`, en: ` Your ${usdN(v.dep)} deposit was released.` }) : { es: " No se cobró nada.", en: " Nothing was charged." } });
  }
  const sinAlt = (await db().query<{ id: string; num: string; dep: number }>(
    `update operations o set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'alt_vencida', door_code = null, updated_at = now()
      where o.kind = 'night' and o.status = 'change_proposed' and o.respond_by < now()${y} returning o.id::text, o.number as num, o.deposit_cents as dep`, a)).rows;
  for (const v of sinAlt) {
    await db().query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [v.id]).catch(() => undefined);
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'cancelled', 'system', $2::jsonb)`, [v.id, JSON.stringify({ es: "No respondió a la otra hora", en: "No answer to the new time" })]);
    // Si la retención no se soltó, la alerta hold_stuck ya la tiene el equipo (soltarRetencion) y el barrido la vuelve a soltar; el aviso dice lo que pasó con ella.
    // Se avisa a los dos, una vez: solo la pasada que cancela la reserva llega aquí (la siguiente ya no la ve).
    const s = await soltarRetencion(v.id, SWEEP);
    await avisarCliente(v.num, "noche_alt_fin", { dev: v.dep ? soltadaO(s, { es: ` Se liberó tu depósito de ${usdN(v.dep)}.`, en: ` Your ${usdN(v.dep)} deposit was released.` }) : { es: " No se cobró nada.", en: " Nothing was charged." } });
    await avisarNeg(v.num, "biz_noche_alt_fin", { dinero: soloCobros(soltadaO(s, v.dep ? { es: ` Se liberó su depósito de ${usdN(v.dep)}.`, en: ` Their ${usdN(v.dep)} deposit was released.` } : { es: " No se cobró nada.", en: " Nothing was charged." }, "negocio")) });
  }
  // «Pasó la noche» (no es un botón): a las 6 AM se cierra. Lista con entrada / mesa que llegó → done; sin marcar → done «sin_marcar»; y si esa mesa tiene un depósito
  // de por medio, «por_aclarar»: se pregunta a los dos y nadie da el dinero por ganado (decisión 1; aclararNoche y cerrarDudas).
  const fin = (await db().query<{ num: string; uid: string }>(
    `update operations o set status = 'done', done_at = now(), door_code = null, updated_at = now(),
            status_detail = case when coalesce((o.details->>'in_n')::int, 0) > 0 then 'entro' when o.details->>'k' = 'lista' then 'sin_entrar' when ${CERO_SQL} then 'nollegaron' when ${DUDA_SQL} then 'por_aclarar' else 'sin_marcar' end,
            details = case when ${DUDA_SQL} and not ${CERO_SQL} then o.details || jsonb_build_object('duda_vence', now() + make_interval(hours => ${cfgSql("noche_aclarar_h")})) else o.details end
       from cities c where c.id = o.city_id and o.kind = 'night' and o.status = 'confirmed' and o.night_date < ${NOCHE_SQL("now()", "c.timezone")}${y}
     returning o.number as num, o.user_id::text as uid`, a)).rows;
  for (const v of fin) {
    const o = await leerNocheComo({ sistema: "barrido-noche" }, "o.number = $1", [v.num]);
    if (o?.detail === "entro") await avisarCliente(v.num, "noche_done");
    if (o?.detail === "nollegaron") await avisarCliente(v.num, "noche_nollego", { dinero: await depositoAlCerrar(o) });
    if (o?.detail === "por_aclarar") {
      const horas = String(await valor("noche_aclarar_h"));
      await avisarCliente(v.num, "noche_duda", { horas });
      await avisarNeg(v.num, "biz_noche_duda", { horas });
    }
  }
  return vencidas.length + sinAlt.length + fin.length + await cerrarDudas(f);
}

/* ── La mesa con depósito que nadie marcó (D2 · decisión 1) ──
   A las 6 AM queda «por_aclarar» y se pregunta a los dos si fue. Los dos iguales: como dicen (el depósito es del local en los dos casos, como todo «no llegó»); distintos: Ayuda, con
   el caso abierto directo al equipo; al vencer el plazo (noche_aclarar_h), uno solo decide y, si callan los dos, vuelve al cliente. Quien cambia el estado (con la fila bloqueada)
   es el único que avisa. La devolución va DESPUÉS de anotar «nadie_dijo», con su llave (nduda-…): si se corta a la mitad, la siguiente pasada la termina, y dos pasadas a la vez
   son la misma devolución. */
const DUDA_SQL = `(coalesce((o.details->>'in_n')::int, 0) = 0 and o.details->>'k' <> 'lista' and coalesce(o.deposit_cents, 0) > 0 and coalesce(o.pay_status, '') in ('held', 'captured', 'partially_refunded'))`;
/* «Entraron 0» marcado cuando ya se podía decir «No llegaron» (pasado lo que se guarda la mesa) es que el local sí la marcó; antes de esa hora solo dice que todavía no llegaban. */
const CERO_SQL = `coalesce(o.details->>'k' <> 'lista' and (o.details->>'in_n')::int = 0 and (o.details->>'in_at')::timestamptz >= (o.night_date + time '12:00' + make_interval(mins => (o.details->>'arrive')::int + coalesce((o.details->>'hold')::int, ${cfgSql("noche_mesa_guardada_min")}))) at time zone c.timezone, false)`;
/* Lo que todavía tiene que decidir alguien: una Ayuda sin resolver o una disputa abierta con el banco. Con eso, el depósito no se mueve solo. */
const PENDE_SQL = `(exists (select 1 from help_requests h where h.operation_id = $1::bigint and h.status in ('open', 'answered', 'escalated'))
            or exists (select 1 from disputes d join payments p on p.id = d.payment_id where p.operation_id = $1::bigint and d.status in ('needs_response', 'under_review')))`;
const dijo = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
/* ── S-83 · KB · El local dijo «No llegaron» y el cliente no ha contestado ──
   El cliente tiene su plazo completo (noche_aclarar_h) desde que el aviso le LLEGÓ: hasta entonces no hay plazo (sin duda_vence) y el depósito no se mueve. Llegó = salió a su teléfono (push o SMS)
   o lo abrió; quedar en la campana no basta. Si cayó en sus horas de silencio, se manda otra vez de día. Si en el mismo plazo no hubo forma de que llegara, lo decide el equipo.
   neg_aviso_at: cuándo empezó a correr. */
const NO_SQL = `(o.details->>'fue_neg' = 'false' and o.details->>'fue_cli' is null)`;
const LLEGO_SQL = `exists (select 1 from notifications n where n.ref_kind = 'night' and n.ref_id = o.number and n.user_id = o.user_id and n.tpl = 'noche_duda_no'
            and (n.read_at is not null or n.opened_at is not null or n.push_status in ('enviado', 'pruebas') or n.sms_status in ('enviado', 'entregado', 'pruebas', 'ahorrado')))`;
/* Lo que se juega el cliente si calla, según el cobro en la base: con su monto, o que ya no hay depósito de por medio. */
async function dineroSiCalla(o: Op): Promise<Bi> {
  const p = await depositoDe(o), horas = await valor("noche_aclarar_h"), $ = usdN(p?.queda ?? 0);
  if ((p?.queda ?? 0) > 0 && ["held", "captured", "partially_refunded"].includes(p!.st)) return { es: `Si no contestas en ${horas} horas, tu depósito de ${$} se queda con el local.`, en: `If you do not answer within ${horas} hours, the venue keeps your ${$} deposit.` };
  return { es: "Tu depósito ya no está cobrado ni retenido.", en: "Your deposit is no longer charged or held." };
}
/* Manda el aviso (una vez; otra de día si cayó en silencio) y, cuando llegó, empieza a correr el plazo. Repetible: la llama la respuesta del local y cada pasada. */
async function avisarNoLlego(numero: string) {
  const mira = async () => (await db().query<{ llego: boolean; hay: boolean; otra: boolean }>(
    `select ${LLEGO_SQL} as llego, count(n.id) > 0 as hay,
            count(n.id) > 0 and bool_and(n.push_status in ('silencio', 'sin_app', 'no', 'fallo') and n.sms_status in ('silencio', 'no', 'fallo', 'baja')) and bool_or('silencio' in (n.push_status, n.sms_status))
              and extract(hour from now() at time zone coalesce(c.timezone, 'America/New_York')) between 7 and 21 as otra
       from operations o join users u on u.id = o.user_id left join cities c on c.id = u.home_city_id left join notifications n on n.ref_kind = 'night' and n.ref_id = o.number and n.user_id = o.user_id and n.tpl = 'noche_duda_no'
      where o.number = $1 and o.kind = 'night' and o.status = 'done' and o.status_detail = 'por_aclarar' and ${NO_SQL} and o.details->>'neg_aviso_at' is null group by o.id, c.timezone`, [numero])).rows[0];
  let x = await mira();
  if (!x) return;
  if (!x.llego && (!x.hay || x.otra)) {
    const o = await leerNocheComo({ sistema: "avisos-noche" }, "o.number = $1", [numero]);
    if (!o) return;
    await avisarCliente(numero, "noche_duda_no", { dinero: await dineroSiCalla(o) }, `noche-no:${numero}${x.hay ? ":dia" : ""}`);
    x = await mira();
  }
  if (!x?.llego) return;
  await tx(async (c) => {
    const r = (await c.query<{ id: string }>(
      `update operations o set details = o.details || jsonb_build_object('neg_aviso_at', now(), 'duda_vence', now() + make_interval(hours => ${cfgSql("noche_aclarar_h")})), updated_at = now()
        where o.number = $1 and o.kind = 'night' and o.status = 'done' and o.status_detail = 'por_aclarar' and ${NO_SQL} and o.details->>'neg_aviso_at' is null returning o.id::text`, [numero])).rows[0];
    if (r) await ev(c, r.id, "night_no_told", "system", null, { es: "El aviso le llegó al cliente: empieza su plazo para contestar", en: "The notice reached the customer: their time to answer starts" });
  });
}
async function cerrarDudas(f: { negocio?: string; userId?: string; numero?: string }): Promise<number> {
  const L = (await db().query<{ num: string }>(
    `select o.number as num from operations o where o.kind = 'night' and o.status = 'done' and ((o.status_detail = 'por_aclarar' and ((o.details->>'duda_vence')::timestamptz < now() or (${NO_SQL} and o.details->>'neg_aviso_at' is null)))
        or (o.status_detail = 'nadie_dijo' and o.details->>'duda_dev' is null)
        or (o.status_detail = 'en_ayuda' and exists (select 1 from help_requests h where h.operation_id = o.id and h.status = 'resolved')))
        and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3) order by (${NO_SQL} and o.details->>'neg_aviso_at' is null), o.id limit 200`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null])).rows;
  // Una mesa en revisión con el depósito solo retenido: a los 7 días la tarjeta suelta la autorización (HORAS_VIVE) y ya no hay qué decidir. Sube a «alta» en la cola del equipo 48 horas antes.
  const { HORAS_VIVE } = await import("./renovar-retencion");
  await qAcceso({ sistema: "barrido-noche" }, `update queue_items q set priority = 'alta' from help_requests h, operations o, payments p
      where q.subject_kind = 'help_request' and q.status = 'open' and q.priority <> 'alta' and q.subject_id = h.id::text and o.id = h.operation_id and o.kind = 'night' and o.status = 'done' and o.status_detail = 'en_ayuda'
        and p.operation_id = o.id and p.kind = 'deposit' and p.status = 'held' and p.held_at < now() - make_interval(hours => $4::int)
        and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3)`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null, HORAS_VIVE - 48]);
  let n = 0;
  for (const v of L) {
    try {
      await avisarNoLlego(v.num);
      const fin = await tx(async (c): Promise<FinDuda | "resuelta" | null> => {
        await ponerAcceso(c, { sistema: "barrido-noche" });
        const o = await leerNoche(c, "o.number = $1", [v.num], true);
        // El equipo ya resolvió la Ayuda (su aviso salió con ella): deja de estar «en revisión» y el depósito retenido sigue su camino (cobros › repararPagos).
        if (o?.status === "done" && o.detail === "en_ayuda")
          return (await c.query(`update operations set status_detail = 'resuelta', updated_at = now() where id = $1::bigint and exists (select 1 from help_requests h where h.operation_id = $1::bigint and h.status = 'resolved')`, [o.id])).rowCount ? "resuelta" : null;
        if (o?.status !== "done" || o.detail !== "por_aclarar") return null;
        // Con una Ayuda ya abierta o el cobro en disputa con el banco, nada se mueve solo: lo decide el equipo.
        // Con la fila bloqueada se mira otra vez el plazo: el local pudo contestar mientras tanto. Un «no llegaron» cuyo aviso no llegó no vence: pasado ese mismo plazo, va al equipo.
        const x = (await c.query<{ ayuda: boolean; vencio: boolean; llego: boolean }>(`select ${PENDE_SQL} as ayuda, ${LLEGO_SQL} as llego,
            coalesce(case when ${NO_SQL} and o.details->>'neg_aviso_at' is null then (o.details->>'fue_neg_at')::timestamptz + make_interval(hours => ${cfgSql("noche_aclarar_h")}) < now()
                          else (o.details->>'duda_vence')::timestamptz < now() end, false) as vencio from operations o where o.id = $1::bigint`, [o.id])).rows[0];
        if (!x?.vencio) return null;
        const fin = decidirDuda(dijo(o.det.fue_cli), dijo(o.det.fue_neg), true, x.ayuda, x.llego && o.det.neg_aviso_at != null);
        await anotarFinDuda(c, o, fin!);
        return fin;
      });
      if (fin && fin !== "nadie_dijo" && fin !== "resuelta") await avisarFinDuda(v.num, fin);
      if (fin !== null) n++;
      if (fin === null || fin === "nadie_dijo") await enSuTurno(v.num, () => devolverNadieDijo(v.num));
    } catch (e) { console.error("[noche] por aclarar", v.num, e instanceof Error ? e.message : e); } // la que falla se intenta en la siguiente pasada; no detiene a las demás
  }
  return n;
}
async function anotarFinDuda(c: PoolClient, o: Op, fin: FinDuda) {
  await c.query(`update operations set status_detail = $2, updated_at = now() where id = $1::bigint`, [o.id, fin]);
  if (fin !== "en_ayuda") return;
  // El caso va directo al equipo. Si ya había una Ayuda de esta reserva (una por reserva), esa misma pasa al equipo, también si estaba contestada o resuelta; y siempre queda en su cola.
  const h = (await c.query<{ id: string }>(
    `insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, escalated_at, escalated_by)
     select 'H-' || nextval('help_request_number_seq'), $1::bigint, $2, $3, u.id, 'otro', 'avisar', case when u.lang = 'en' then $6 else $5 end, 'escalated', now(), 'system' from users u where u.id = $4::uuid
     on conflict (operation_id) do update set status = 'escalated', escalated_at = case when help_requests.status = 'escalated' then help_requests.escalated_at else now() end,
       escalated_by = case when help_requests.status = 'escalated' then help_requests.escalated_by else 'system' end, resolved_at = null, closed_by = null, updated_at = now() returning id::text`,
    [o.id, o.biz, o.city, o.uid, "Lo abrió To'Latino: la mesa quedó sin marcar y no está claro si el cliente llegó. Falta decidir de quién es el depósito.",
      "Opened by To'Latino: the table was left unmarked and it is not clear whether the customer arrived. Whose deposit it is still has to be decided."])).rows[0]!;
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'normal' on conflict do nothing`, [h.id, o.biz, o.city]);
}
async function avisarFinDuda(numero: string, fin: FinClaro) {
  if (fin === "en_ayuda") { await avisarCliente(numero, "noche_duda_ayuda"); await avisarNeg(numero, "biz_noche_duda_ayuda"); return; }
  const o = await leerNocheComo({ sistema: "avisos-noche" }, "o.number = $1", [numero]);
  if (!o) return;
  const que: Bi = fin === "entro" ? { es: "consta que fuiste", en: "it is recorded that you went" } : { es: "consta que no llegaste", en: "it is recorded that you did not arrive" };
  const m = await dineroDuda(o, fin === "entro");
  await avisarCliente(numero, "noche_duda_fin", { que, dinero: m.cliente });
  await avisarNeg(numero, "biz_noche_duda_fin", { que: fin === "entro" ? { es: "consta que llegaron", en: "it is recorded that they arrived" } : { es: "consta que no llegaron", en: "it is recorded that they did not arrive" }, dinero: m.local });
}
/* El depósito de la mesa ya aclarada, dicho a cada parte según el cobro: lo que queda de lo cobrado, lo que sigue retenido o que no se cobró. Al cliente que fue le va a su cuenta. */
const depositoDe = (o: Op) => txAcceso({ sistema: "avisos-noche" }, async (c) => (await c.query<{ st: string; queda: number; codigo: string | null }>(
    `select p.status as st, p.failure_code as codigo, cobro_queda(p.id) as queda
       from payments p where p.operation_id = $1::bigint and p.kind = 'deposit'`, [o.id])).rows[0]);
async function dineroDuda(o: Op, fue: boolean): Promise<{ cliente: Bi; local: import("./aviso-dinero").DineroEquipo }> {
  const d = await dichoDuda(o, fue);
  // Quien atiende la mesa y no lleva Cobros sabe que ya pagó una parte, para no cobrarle la cuenta entera.
  return { cliente: d.cliente, local: soloCobros(d.local, d.pagado ? { es: " Ya pagó una parte: pregúntale a quien lleva Cobros cuánto se descuenta.", en: " They already paid part of it: ask whoever handles Payments how much to take off." } : undefined) };
}
async function dichoDuda(o: Op, fue: boolean): Promise<{ cliente: Bi; local: Bi; pagado?: true }> {
  const p = await depositoDe(o);
  const { CAPTURA_TERMINAL } = await import("./cobros"), $ = usdN(p?.queda ?? 0);
  if ((p?.st === "captured" || p?.st === "partially_refunded") && p.queda > 0) return { ...(fue ? { pagado: true as const } : {}), cliente: fue ? { es: ` Tu depósito de ${$} va a tu cuenta en el local.`, en: ` Your ${$} deposit goes toward your bill at the venue.` } : await depositoAlCerrar(o),
    local: fue ? { es: ` Su depósito de ${$} se cobró y va a su cuenta.`, en: ` Their ${$} deposit was charged and goes toward their bill.` } : { es: ` Su depósito de ${$} se queda contigo.`, en: ` You keep their ${$} deposit.` } };
  if (p?.st === "held" && !CAPTURA_TERMINAL.has(p.codigo ?? "")) return { cliente: await depositoAlCerrar(o), local: { es: ` Su depósito de ${$} sigue retenido: todavía no se cobró.`, en: ` Their ${$} deposit is still held: it has not been charged yet.` } };
  if (p?.st === "refunded" || p?.st === "partially_refunded") return { cliente: { es: " Tu depósito ya se te había devuelto.", en: " Your deposit had already been refunded." }, local: { es: " Su depósito ya se le había devuelto.", en: " Their deposit had already been refunded." } };
  return { cliente: { es: " Tu depósito no se cobró.", en: " Your deposit was not charged." }, local: { es: " Su depósito no se cobró.", en: " Their deposit was not charged." } };
}
/* 25 dic · Una pasada a la vez: la otra leería la devolución a medias y diría «va en camino» de una que ya llegó. Vence solo a los 2 minutos si el proceso muere. */
async function enSuTurno(numero: string, fn: () => Promise<void>) {
  const turno = randomUUID(), t = await db().query(`update operations set details = details || jsonb_build_object('duda_turno', jsonb_build_object('m', $2::text, 'hasta', now() + interval '2 minutes'))
    where number = $1 and details->>'duda_dev' is null and (not (details ? 'duda_turno') or (details->'duda_turno'->>'hasta')::timestamptz < now())`, [numero, turno]);
  if (!t.rowCount) return;
  try { await fn(); }
  finally { await db().query(`update operations set details = details - 'duda_turno' where number = $1 and details->'duda_turno'->>'m' = $2`, [numero, turno]).catch(() => undefined); }
}
/* Lo que nadie aclaró vuelve al cliente. Cada pasada mira otra vez si alguien pidió ayuda o abrió una disputa (salvo que la devolución ya esté anotada). Solo se da por hecho, y se avisa, cuando
   ya no queda nada retenido: lo que no se soltó se intenta en la siguiente pasada; lo que resultó cobrado se vuelve a leer y se devuelve con la misma llave. */
async function devolverNadieDijo(numero: string) {
  const x = { actorId: null, motivo: "Nadie marcó la mesa ni contestó a tiempo", idem: `nduda-${numero}`, por: "policy" as const };
  const o = await tx(async (c): Promise<Op | "en_ayuda" | null> => {
    await ponerAcceso(c, { sistema: "barrido-noche" });
    const z = await leerNoche(c, "o.number = $1", [numero], true);
    if (z?.detail !== "nadie_dijo" || z.det.duda_dev != null) return null;
    const p = (await c.query<{ alto: boolean }>(`select ${PENDE_SQL} and not exists (select 1 from refunds r where split_part(r.idem_key, '~fallida-', 1) = $2) as alto`, [z.id, x.idem])).rows[0];
    if (!p?.alto) return z;
    await anotarFinDuda(c, z, "en_ayuda");
    return "en_ayuda";
  });
  if (o === "en_ayuda") await avisarFinDuda(numero, o);
  if (!o || o === "en_ayuda") return;
  const alCliente = async (z: Op) => (z.pay === "released" ? { e: "liberada" as const, monto: z.amount ?? z.dep } : devolverAlCancelar(z, x));
  let d = await alCliente(o);
  if (d.e === "cobrada") { const y = await leerNocheComo({ sistema: "barrido-noche" }, "o.number = $1", [numero]); if (y) d = await alCliente(y); }
  if (d.e === "retenida" || d.e === "cobrada") return;
  // Solo la pasada que lo anota avisa.
  const mia = (await db().query(`update operations set details = details || $2::jsonb, updated_at = now() where id = $1::bigint and details->>'duda_dev' is null`, [o.id, JSON.stringify({ duda_dev: d.e })])).rowCount;
  if (!mia) return;
  await avisarCliente(numero, "noche_duda_nadie", { dinero: dineroAlCancelar(d) });
  await avisarNeg(numero, "biz_noche_duda_nadie", { dinero: soloCobros(dineroAlNegocio(d)) });
}
/* «¿Fuiste?» (el cliente) y «¿Llegaron?» (el local): una respuesta cada uno, que no se cambia. */
export async function aclararNoche(quien: { usuario: string } | { negocio: string }, numero: string, fue: boolean, actorId: string): Promise<ResN> {
  if (!NUM_N.test(numero)) return no("Esa reserva no existe.", "That booking does not exist.");
  if (typeof fue !== "boolean") return no("Elige sí o no.", "Choose yes or no.");
  const cli = "usuario" in quien, yo = cli ? "fue_cli" : "fue_neg";
  await vencerNoche(cli ? { userId: quien.usuario, numero } : { negocio: quien.negocio, numero });
  let fin: FinDuda | null = null, espera = false;
  const r = await tx(async (c): Promise<ResN> => {
    await ponerAcceso(c, quien);
    const o = cli ? await leerNoche(c, "o.user_id = $1 and o.number = $2", [quien.usuario, numero], true) : await leerNoche(c, "o.business_id = $1 and o.number = $2", [quien.negocio, numero], true);
    if (!o) return no("Esa reserva no existe.", "That booking does not exist.");
    if (dijo(o.det[yo]) !== null) return no("Ya respondiste. Si te equivocaste, usa Ayuda.", "You already answered. If it was a mistake, use Help.");
    if (o.status !== "done" || o.detail !== "por_aclarar") return no("Esta reserva ya se cerró. Actualiza la pantalla.", "This booking is already closed. Refresh the screen.");
    // S-83 · El local que contesta pasado su plazo ya no cambia nada: el depósito sigue su camino de vuelta.
    if (!cli && !(await c.query<{ si: boolean }>(`select (details->>'duda_vence')::timestamptz > now() as si from operations where id = $1::bigint`, [o.id])).rows[0]?.si)
      return no("Tu plazo para contestar ya pasó.", "Your time to answer has passed.");
    // Su «No llegaron» con el cliente callado: el plazo de los dos deja de correr y empieza otro, entero, cuando el aviso le llegue (avisarNoLlego).
    espera = !cli && !fue && dijo(o.det.fue_cli) === null;
    await c.query(`update operations set details = ${espera ? "(details - 'duda_vence')" : "details"} || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ [yo]: fue, [`${yo}_at`]: new Date().toISOString() })]);
    await ev(c, o.id, cli ? "night_said" : "night_biz_said", cli ? "user" : "member", actorId, cli ? { es: fue ? "El cliente dijo que sí fue" : "El cliente dijo que no fue", en: fue ? "The customer said they went" : "The customer said they did not go" }
      : { es: fue ? "El local dijo que llegaron" : "El local dijo que no llegaron", en: fue ? "The venue said they arrived" : "The venue said they did not arrive" });
    fin = decidirDuda(cli ? fue : dijo(o.det.fue_cli), cli ? dijo(o.det.fue_neg) : fue, false);
    if (fin) await anotarFinDuda(c, o, fin);
    return { ok: true };
  });
  // La respuesta ya quedó guardada: un aviso que falla se anota, no dice que no se guardó.
  if (r.ok && espera) await avisarNoLlego(numero).catch((e) => console.error("[noche] aviso de «no llegaron»", numero, e instanceof Error ? e.message : e)); // la siguiente pasada lo intenta otra vez
  if (r.ok && fin) await avisarFinDuda(numero, fin as FinClaro).catch((e) => console.error("[noche] aviso de lo aclarado", numero, e instanceof Error ? e.message : e));
  return r;
}

/* ── Si sube el cover de una noche con listas o mesas vivas (el cover, o lo de «después de»; hoy o cualquiera de las noches que se pueden pedir): un aviso a cada una que lo
   pidió. Lo enviado no cambia. `antes` es la herramienta de antes de guardar: se avisa de las noches que subieron con este cambio, no otra vez de las demás. ── */
const coverDe = (h: HerrNoche, cover: number): CoverDe => ({ cover, after: h.afterMin != null && h.afterCents != null && h.afterCents > cover ? { min: h.afterMin, cents: h.afterCents } : null });
export async function avisarCoverSube(negocio: string, antes: HerrNoche) {
  const h = await herramientaNoche(negocio);
  if (!h) return 0;
  const sube = new Map<string, CoverDe>();
  for (const n of h.noches) { const v = antes.noches.find((z) => z.fecha === n.fecha); if (v && coverSube(coverDe(antes, v.cover), coverDe(h, n.cover))) sube.set(n.fecha, coverDe(h, n.cover)); }
  if (!sube.size) return 0;
  const L = (await db().query<{ num: string; d: string }>(
    `select o.number as num, o.night_date::text as d from operations o where o.business_id = $1 and o.kind = 'night' and o.status = any($2::text[]) and o.night_date = any($3::date[]) and coalesce((o.details->>'sms')::boolean, true)`,
    [negocio, VIVAS, [...sube.keys()]])).rows;
  let avisadas = 0;
  for (const x of L) {
    const o = await leerNocheComo({ negocio }, "o.number = $1", [x.num]), nuevo = sube.get(x.d)!;
    // Con lo que copió ESTA reserva: si ya tenía ese cover o uno mayor, para ella no subió.
    if (!o || (o.det.cover_cents != null && !coverSube({ cover: Number(o.det.cover_cents), after: (o.det.after as CoverDe["after"]) ?? null }, nuevo))) continue;
    avisadas++;
    // El cover que copió su reserva (la mesa ya lo dice en puertaTexto).
    const suyo = coverAl(Number(o.det.cover_cents ?? 0), (o.det.after as CoverDe["after"]) ?? null, o.det.k === "lista" ? Number(o.det.list_until ?? 0) : Number(o.det.arrive));
    const mas = (es: boolean) => (o.det.k !== "lista" || o.det.cover_cents == null ? "" : es ? `; después, ${suyo ? `cover ${usdN(suyo)}` : "sin cover"}` : `; after that, ${suyo ? `${usdN(suyo)} cover` : "no cover"}`);
    await avisarCliente(x.num, "noche_cover", { cover: { es: coverDeL(nuevo, true), en: coverDeL(nuevo, false) }, puerta: { es: `${puertaTexto(o.det, true)}${mas(true)}.`, en: `${puertaTexto(o.det, false)}${mas(false)}.` } });
  }
  return avisadas;
}

const HORAS_DUDA = `case when o.status_detail = 'por_aclarar' then greatest(1, ceil(extract(epoch from coalesce((o.details->>'duda_vence')::timestamptz - now(), make_interval(hours => ${cfgSql("noche_aclarar_h")}))) / 3600))::int end`;
/* La línea de tiempo que ve cada parte. Mientras falta aclarar, ninguna recibe la respuesta de la otra (`oculto`: su evento), ni en los datos de la página. */
const lineaDe = async (op: string, detalle: string | null, oculto: "night_said" | "night_biz_said") => (await db().query<{ at: string; kind: string; note: Bi | null }>(
  `select at::text, kind, note from operation_events where operation_id = $1::bigint and ($2::text is null or kind <> $2) order by operation_events.at, id`, [op, detalle === "por_aclarar" ? oculto : null])).rows;
/* «el sábado 26 a las 9:14 PM», en la hora del local. */
const hastaL = (iso: string, tz: string): Bi => {
  const t = new Date(iso), f = (l: string, o: Intl.DateTimeFormatOptions) => t.toLocaleString(l, { timeZone: tz, ...o }), h = f("en-US", { hour: "numeric", minute: "2-digit" });
  return { es: `el ${f("es-US", { weekday: "long" })} ${f("es-US", { day: "numeric" })} a las ${h}`, en: `${f("en-US", { weekday: "long", month: "short", day: "numeric" })} at ${h}` };
};
/* ── Tu noche (APP-NEG-NOCHE-ESTADO) ── */
export type NocheVista = {
  // 9v · Las devoluciones que no están hechas: en camino o que no salieron (cobros › devolucionesDe).
  devolucion: { camino: number; fallida: number };
  numero: string; status: string; detalle: string | null; k: "lista" | "mesa" | "vip"; negocio: { id: string; nombre: string; telefono: string | null; direccion: string | null; alConfirmar: boolean; foto: string | null };
  svc: Bi; night: string; hoy: boolean; dow: number; llega: number; pax: number; occ: string | null; nota: string | null; code: string | null; puerta: { es: string; en: string };
  edad: number; hold: number; resp: number | null; corteBase: number; cut: number | null; nowN: number; dep: number; pago: { st: string | null; monto: number; devuelto: number; marca: string | null; l4: string | null };
  alt: VistaAlt | null; bajo: boolean; motivoNeg: string | null; perdio: boolean; inN: number | null; cover: number; gratis: boolean; resena: boolean; mesa: MesaCuenta | null;
  // La que nadie marcó: cuántas horas quedan para decir si fuiste y lo que ya dijiste. Lo del local no se enseña hasta que se cierre, salvo su «No llegaron» si aún no contestas (S-83 · KB):
  // `no`, hasta cuándo puedes contestar (null: el aviso todavía no te llegó y el plazo no corre) y cuánto depósito se juega.
  duda: { horas: number; dije: boolean | null; no: { hasta: Bi | null; monto: number } | null } | null;
  // S-70 · El local pide marcar su llegada antes de su momento: lo que cambia para él y su respuesta.
  adelanto: { id: string; detalle: Bi } | null;
  linea: { at: string; kind: string; note: Bi | null }[];
};
export async function nocheVista(userId: string, numero: string): Promise<NocheVista | null> {
  if (!NUM_N.test(numero)) return null;
  await vencerNoche({ userId, numero });
  const o = (await qAcceso<{ id: string; num: string; tz: string; status: string; detail: string | null; det: Record<string, unknown>; night: string; hoy: string; nowN: number; pax: number; note: string | null; code: string | null;
    horas: number | null; dep: number; biz: string; nombre: string; phone: string | null; address: string | null; alConfirmar: boolean; foto: string | null; pst: string | null; codigo: string | null; amt: number | null; dev: number | null; marca: string | null; l4: string | null; resp: number | null }>({ usuario: userId },
    `select o.id::text, o.number as num, c.timezone as tz, case when o.status = 'pending' and o.respond_by is not null then greatest(1, ceil(extract(epoch from o.respond_by - now()) / 60))::int end as resp, ${HORAS_DUDA} as horas, o.status, o.status_detail as detail, o.details as det, o.night_date::text as night, ${NOCHE_SQL("now()", "c.timezone")}::text as hoy,
            (extract(epoch from (now() at time zone c.timezone) - (o.night_date + time '12:00')) / 60)::int as "nowN", o.party_size as pax, o.customer_note as note, o.door_code as code,
            o.deposit_cents as dep, b.id as biz, b.name as nombre, b.phone, case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end as address, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", ${FOTO_NEG("b")} as foto,
            p.status as pst, p.failure_code as codigo, p.amount_cents as amt, p.refunded_cents as dev, p.card_brand as marca, p.card_last4 as l4
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id left join payments p on p.operation_id = o.id and p.kind = 'deposit'
      where o.kind = 'night' and o.number = $1 and o.user_id = $2`, [numero, userId])).rows[0];
  if (!o) return null;
  const alt = o.status === "change_proposed" ? (await db().query<{ m: number }>(`select (proposed->>'m')::int as m from change_proposals where operation_id = $1::bigint and status = 'open' order by id desc limit 1`, [o.id])).rows[0] ?? null : null;
  const L = await lineaDe(o.id, o.detail, "night_biz_said");
  const resena = (await db().query(`select 1 from reviews where operation_id = $1::bigint and status <> 'removed' limit 1`, [o.id]).catch(() => ({ rowCount: 0 }))).rowCount! > 0;
  const d = o.det, p = o.status === "confirmed" && o.night === o.hoy && !yaEntro(o) ? await adelantoAbierto(o.id, userId, await cuandoEntra(db(), o)) : null;
  const adelanto = p && p.paso === PASO_ENTRADA && await pedidoVigente(db(), o, p.id) ? { id: p.id, detalle: p.detalle } : null;
  return {
    numero: o.num, status: o.status, detalle: o.detail, k: d.k as NocheVista["k"], negocio: { id: o.biz, nombre: o.nombre, telefono: o.phone, direccion: o.address, alConfirmar: o.alConfirmar, foto: o.foto },
    svc: d.svc as Bi, night: o.night, hoy: o.night === o.hoy, dow: new Date(`${o.night}T12:00:00Z`).getUTCDay(), llega: Number(d.arrive), pax: o.pax, occ: (d.occ as string) ?? null, nota: o.note,
    // El código solo mientras la reserva está viva (y nunca antes de que el local confirme la mesa).
    code: o.status === "confirmed" ? o.code : null, puerta: { es: puertaTexto(d, true), en: puertaTexto(d, false) }, edad: Number(d.edad ?? 21), hold: Number(d.hold ?? await valor("noche_mesa_guardada_min")), resp: o.resp, corteBase: await valor("noche_corte_min"),
    cut: d.cut == null ? null : Number(d.cut), nowN: o.nowN, dep: o.dep, pago: { st: pagoDicho(o.status, o.pst, o.codigo), monto: o.amt ?? o.dep, devuelto: o.dev ?? 0, marca: o.marca, l4: o.l4 }, alt: alt ? vistaAlt(d, o.pax, o.dep, alt.m) : null, bajo: d.bajo === true, motivoNeg: (d.motivoNeg as string) ?? null,
    perdio: !!d.perdio, inN: d.in_n == null ? null : Number(d.in_n), cover: Number(d.cover_cents ?? 0), gratis: d.gratis === true, resena, mesa: d.k === "lista" ? null : mesaDe(d, o.pax), duda: o.detail === "por_aclarar" ? { horas: o.horas ?? 1, dije: dijo(d.fue_cli), no: dijo(d.fue_neg) === false && dijo(d.fue_cli) === null ? { hasta: d.neg_aviso_at && d.duda_vence ? hastaL(String(d.duda_vence), o.tz) : null, monto: ["held", "captured", "partially_refunded"].includes(pagoDicho(o.status, o.pst, o.codigo) ?? "") ? Math.max(0, (o.amt ?? 0) - (o.dev ?? 0)) : 0 } : null } : null, adelanto, linea: L,
    devolucion: await devolucionesDe(o.id),
  };
}

/* ── Panel: lo que espera respuesta, las mesas de esta noche y la lista de esta noche (la puerta) ── */
export type FilaNoche = { numero: string; st: string; detalle: string | null; who: string; k: string; svc: Bi; night: string; llega: number; pax: number; occ: string | null; nota: string | null;
  dep: number; pay: string | null; code: string | null; inN: number | null; llego: boolean; resp: number | null; cupo: number | null; nowN: number; hold: number; esHoy: boolean; horas: number | null; fueNeg: boolean | null;
  // S-70 · Desde qué minuto de la noche se marca su entrada (null: ya se puede, o ya no toca).
  desdeN: number | null };
export async function nocheHoy(negocio: string): Promise<{ dudas: FilaNoche[]; esperan: FilaNoche[]; mesas: FilaNoche[]; lista: FilaNoche[]; hoy: string; nowN: number }> {
  await vencerNoche({ negocio });
  // Un local que no está activo no ve su noche, pero sí puede contestar por la mesa que quedó sin marcar.
  const activo = await contexto(db(), negocio);
  const x = activo ?? (await db().query<{ hoy: string; ahoraN: number }>(`select ${NOCHE_SQL("now()", "ci.timezone")}::text as hoy, (extract(epoch from (now() at time zone ci.timezone) - (${NOCHE_SQL("now()", "ci.timezone")} + time '12:00')) / 60)::int as "ahoraN"
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  if (!x) return { dudas: [], esperan: [], mesas: [], lista: [], hoy: "", nowN: 0 };
  const R = (await db().query<FilaNoche & { item: string; tables: number; conSi: boolean }>(
    `select /* pantalla */ o.number as numero, o.status as st, o.status_detail as detalle, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as who,
            o.details->>'k' as k, o.details->'svc' as svc, o.night_date::text as night, (o.details->>'arrive')::int as llega, o.party_size as pax, o.details->>'occ' as occ, o.customer_note as nota,
            o.deposit_cents as dep, o.pay_status as pay, case when o.status = 'confirmed' then o.door_code end as code, (o.details->>'in_n')::int as "inN", coalesce((o.details->>'llego')::boolean, false) as llego,
            case when o.status = 'pending' then greatest(0, ceil(extract(epoch from o.respond_by - now()) / 60))::int end as resp, o.details->>'item' as item,
            coalesce((i.svc_attrs->>'tables')::int, 1) as tables, coalesce((o.details->>'hold')::int, ${cfgSql("noche_mesa_guardada_min")}) as hold, o.night_date = $2::date as "esHoy", $3::int as "nowN", null::int as cupo, ${HORAS_DUDA} as horas, (o.details->>'fue_neg')::boolean as "fueNeg", ${CON_SI}
       from operations o join users u on u.id = o.user_id left join items i on i.id = (o.details->>'item')::bigint
      where o.business_id = $1 and o.kind = 'night' and ($4::boolean and ((o.status in ('pending', 'change_proposed') and o.night_date >= $2::date) or (o.night_date = $2::date and o.status in ('confirmed', 'done') and not ${YA_ERA_DE_OTRO()}))
             or (o.status = 'done' and o.status_detail = 'por_aclarar'))
      order by o.night_date, (o.details->>'arrive')::int, o.id`, [negocio, x.hoy, x.ahoraN, !!activo])).rows;
  // El cupo de cada mesa esa noche: las mesas de ese tipo menos TODAS las reservas vivas (esta incluida), de cualquier día de la lista.
  const C = (await db().query<{ d: string; item: string; n: number }>(
    `select night_date::text as d, details->>'item' as item, count(*)::int as n from operations where business_id = $1 and kind = 'night' and status = any($2::text[]) and night_date >= $3::date group by 1, 2`, [negocio, VIVAS, x.hoy])).rows;
  const vivas = (n: string, item: string) => C.find((z) => z.d === n && z.item === item)?.n ?? 0;
  // La nota de la persona es para el local: en la vista del equipo no sale (como en Pedidos).
  const abre = R.some((z) => z.esHoy && z.k === "lista" && z.st === "confirmed") ? await abreEsaNoche(db(), negocio, x.hoy) : null, antes = Number(await valor("antes_min_noche"));
  const F = R.map(({ item, tables, conSi, ...z }) => ({ ...z, nota: soloLectura() ? null : z.nota, desdeN: z.st === "confirmed" && z.esHoy ? desdeFila({ ...z, conSi }, abre, antes, x.ahoraN) : null, cupo: z.k === "lista" ? null : Math.max(0, tables - vivas(z.night, item)) }));
  return { dudas: F.filter((z) => z.detalle === "por_aclarar" && z.fueNeg == null), esperan: F.filter((z) => z.st === "pending" || z.st === "change_proposed"), mesas: F.filter((z) => z.esHoy && z.k !== "lista" && (z.st === "confirmed" || z.st === "done")),
    lista: F.filter((z) => z.esHoy && z.k === "lista" && (z.st === "confirmed" || z.st === "done")), hoy: x.hoy, nowN: x.ahoraN };
}
export type NochePanelV = FilaNoche & { dicho: string | null /* el pago como se dice (pagoDicho) */; slots: number[]; puerta: Bi; edad: number; mesa: MesaCuenta | null; motivoNeg: string | null; linea: { at: string; kind: string; note: Bi | null }[];
  // S-70 · Si ya se puede marcar su entrada; si no, desde cuándo y cómo va el pedido de adelantarla. `deshecha`: se marcó y se deshizo.
  entrada: { vale: boolean; msg: Bi | null; pedido: "open" | "declined" | null; puedeProponer: boolean } | null; deshecha: boolean };
export async function nochePanel(negocio: string, numero: string): Promise<NochePanelV | null> {
  if (!NUM_N.test(numero)) return null;
  if (await yaEraDeOtro(negocio, numero)) return null;
  const H = await nocheHoy(negocio);
  let f = [...H.dudas, ...H.esperan, ...H.mesas, ...H.lista].find((z) => z.numero === numero) ?? null;
  const o = await leerNocheComo({ negocio }, "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o) return null;
  if (!f) f = { numero, st: o.status, detalle: o.detail, who: o.cliente ?? "Cliente", k: String(o.det.k), svc: o.det.svc as Bi, night: o.night, llega: Number(o.det.arrive), pax: o.pax, occ: (o.det.occ as string) ?? null,
    nota: null, dep: o.dep, pay: o.pay, code: null, inN: o.det.in_n == null ? null : Number(o.det.in_n), llego: !!o.det.llego, resp: null, cupo: null, nowN: o.nowN, hold: Number(o.det.hold ?? await valor("noche_mesa_guardada_min")), esHoy: o.night === o.hoy, desdeN: null, fueNeg: dijo(o.det.fue_neg),
    horas: o.detail !== "por_aclarar" ? null : o.det.duda_vence ? Math.max(1, Math.ceil((new Date(String(o.det.duda_vence)).getTime() - Date.now()) / 3600e3)) : await valor("noche_aclarar_h") };
  const x = await contexto(db(), negocio), s = await servicio(db(), negocio, String(o.det.item), o.id);
  const slots = x && s && f.st === "pending" ? ((await noches(db(), x, s)).find((n) => n.fecha === o.night)?.slots ?? []).filter((m) => m !== f!.llega) : [];
  const L = await lineaDe(o.id, o.detail, "night_said");
  const h = o.status === "confirmed" && o.night === o.hoy ? await yaEsHora(db(), { op: o.id, paso: PASO_ENTRADA, que: "hecho", cuando: await cuandoEntra(db(), o) }) : null;
  const entrada = !h ? null : h.vale ? { vale: true, msg: null, pedido: null, puedeProponer: false } : { vale: false, msg: h.msg, pedido: h.pedido, puedeProponer: h.puedeProponer };
  return { ...f, dicho: pagoDicho(o.status, o.pay, o.codigo), slots, puerta: { es: puertaTexto(o.det, true), en: puertaTexto(o.det, false) }, edad: Number(o.det.edad ?? 21), mesa: o.det.k === "lista" ? null : mesaDe(o.det, o.pax), motivoNeg: (o.det.motivoNeg as string) ?? null, linea: L, entrada, deshecha: !!o.det.deshecho };
}
