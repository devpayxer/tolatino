import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, txAcceso } from "./acceso-db";
import { alCliente, alNegocio, CAMBIO, cuando, deLaBase, ev, leer, no, NO_EXISTE, propuestas, type Res, type Sol } from "./catering-lee";
import { ALERGENOS, esClase, MODOS, NUM_CAT, type Bi, type Clase, type Propuesta } from "./catering-comun";
import { cerrarCatering } from "./catering-cobro";
import { decirSemanal, naceSemana } from "./chef-semana";
import { contexto } from "./citas";
import { cobrarYDecir, porDecir } from "./cobro-dicho";
import { cobrarOperacion, devolucionesDe, registrarRetencion, type Retenida } from "./cobros";
import { valores } from "./config";
import { db, tx } from "./db";
import { alNoRetener } from "./deposito-comun";
import { usd } from "./dinero-comun";
import { ENTORNO } from "./entorno";
import { diaEvp } from "./evento-privado-comun";
import { guardia } from "./guardia-retencion";
import { cerrarLlave, llaveCambiada } from "./llave-servidor";
import { notaLinea } from "./nota-linea";
import { pasarela } from "./pagos/pasarela";
import { bancoPide } from "./pagos/verificacion";
import { sinParte, textoParte, textoParteFuera } from "./partes-vivas";
import { ABIERTO_MIN, PISO_RELOJ } from "./plazo-negocio";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { topePersona } from "./tope-persona";
import { FOTO_ITEM } from "./foto-se-ve";
import { montoVisto, type Montos } from "./monto-visto";
import { CONTROL_OK } from "./visible-publico";

/* C-8a y C-8b · Catering, chef, barra sin alcohol y camión para un evento: lo que hace la persona. Plan y reglas C1 a C24: docs/diseno/plan/comida-parte-3.md.
   - Es una operación 'private_event' con su clase en catering_eventos; el evento en el local (lib/evento-privado.ts) no la toca.
   - Pedir no cobra ni aparta la fecha. El monto lo calcula la base en cada propuesta; se acepta la última versión vigente y se paga el monto que la persona vio.
   - El resto, la propina y todo lo que cierra un evento con dinero viven en lib/catering-cobro.ts. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, YMD = /^\d{4}-\d{2}-\d{2}$/, PM = /^pm_[A-Za-z0-9_]{3,200}$/;
const masDias = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ent = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
const HORA = (m: unknown) => { const n = ent(m, 0, 1425); return n !== null && n % 15 === 0 ? n : null; };

/* ── Lo que ofrece un negocio (público, como su menú) ── */
export type OfertaCatering = { clase: Clase; negocio: { id: string; nombre: string; ciudad: string }; minPersonas: number; maxPersonas: number; dias: number; depositoPct: number; plazoDias: number; millas: number; modos: string[]; cadaSemana: boolean;
  platos: { id: string; nombre: Bi; cents: number; unidad: string | null; alcanza: number | null; foto: string | null }[]; desde: string; hasta: string };
const OFRECE = `a.activo and flag_en_ciudad(catering_flag(a.clase), a.city_id) and catering_permiso(a.business_id, a.clase)`;
export async function clasesDe(negocio: string): Promise<Clase[]> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — OFRECE es un texto fijo de este archivo
  return (await db().query<{ k: Clase }>(`select a.clase as k from catering_ajustes a where a.business_id = $1 and ${OFRECE} order by array_position(array['catering', 'chef', 'barra', 'camion'], a.clase)`, [negocio])).rows.map((x) => x.k);
}
export async function ofertaCatering(negocio: string, clase: string): Promise<OfertaCatering | null> {
  if (!esClase(clase)) return null;
  const x = await contexto(db(), negocio, ["NEG-FOOD"]);
  if (!x?.cuenta) return null; // sin cuenta de cobro no se podría pagar ninguna propuesta
  // nosemgrep: tolatino-sql-con-texto-interpolado — OFRECE es un texto fijo de este archivo
  const a = (await db().query<{ min: number; max: number; dias: number; pct: number; plazo: number; millas: number; modos: string[]; semanal: boolean; ciudad: string }>(
    `select a.min_personas as min, a.max_personas as max, a.lead_days as dias, a.deposito_pct as pct, a.plazo_dias as plazo, a.millas, a.modos, a.cada_semana as semanal, c.name as ciudad from catering_ajustes a join cities c on c.id = a.city_id where a.business_id = $1 and a.clase = $2 and ${OFRECE}`, [negocio, clase])).rows[0];
  if (!a) return null;
  const P = (await db().query<OfertaCatering["platos"][number]>(
    `select i.id::text, i.name as nombre, i.price_cents as cents, i.unit as unidad, p.alcanza, ${FOTO_ITEM("i")} as foto from catering_platos p join items i on i.id = p.item_id
      where p.business_id = $1 and p.clase = $2 and p.ofrece and i.status = 'live' and i.sell and i.removed_at is null and ${CONTROL_OK("i")} and not coalesce(i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol', false) order by p.sort, i.id limit 200`, [negocio, clase])).rows;
  const cfg = await valores("catering_dias_adelante");
  return { clase, negocio: { id: x.id, nombre: x.name, ciudad: a.ciudad }, minPersonas: a.min, maxPersonas: a.max, dias: a.dias, depositoPct: a.pct, plazoDias: a.plazo, millas: a.millas, modos: clase === "catering" ? a.modos : [], cadaSemana: a.semanal, platos: P,
    desde: masDias(x.hoy, a.dias), hasta: masDias(x.hoy, cfg.catering_dias_adelante) };
}

/* ── Pedir (sin dinero) ── */
export type PedirIn = { clase: string; modo?: string | null; fecha: string; m: number; dur: number; personas: number; direccion: string; platos?: string[]; alergenos?: string[]; alergiaNota?: string; presupuesto?: number | null; nota?: string; /* C24 · el chef va cada semana, ese día y a esa hora */ cadaSemana?: boolean; clave: string };
export async function pedirCatering(userId: string, negocio: string, f: PedirIn): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !UUID.test(String(f?.direccion))) return no("Elige la dirección del evento.", "Choose the event address.");
  if (!esClase(f.clase)) return no("Elige qué necesitas.", "Choose what you need.");
  const clase = f.clase, m = HORA(f.m), dur = ent(f.dur, 30, 900), p = ent(f.personas, 1, 1000);
  if (!YMD.test(String(f.fecha)) || m === null) return no("Elige la fecha y la hora.", "Choose the date and time.");
  if (dur === null) return no("Elige cuánto dura.", "Choose how long it lasts.");
  if (p === null) return no("Escribe cuántas personas van.", "Enter how many guests are coming.");
  const modo = clase === "catering" ? ((MODOS as readonly string[]).includes(String(f.modo)) ? String(f.modo) : null) : null;
  if (clase === "catering" && !modo) return no("Elige bandejas, buffet o servicio en la mesa.", "Choose trays, buffet or table service.");
  const nota = notaLinea(f.nota, 500), an = notaLinea(f.alergiaNota, 200);
  if (!nota.ok) return nota;
  if (!an.ok) return an;
  const al = [...new Set((Array.isArray(f.alergenos) ? f.alergenos : []).map(String))];
  if (al.some((x) => !(ALERGENOS as readonly string[]).includes(x))) return no("Revisa las alergias.", "Check the allergies.");
  const pres = f.presupuesto == null ? null : ent(f.presupuesto, 100, 10_000_000);
  if (f.presupuesto != null && pres === null) return no("Revisa el presupuesto.", "Check the budget.");
  const plat = [...new Set((Array.isArray(f.platos) ? f.platos : []).map(String))];
  if (plat.length > 30 || plat.some((x) => !/^\d{1,18}$/.test(x))) return no("Revisa los platos que elegiste.", "Check the dishes you chose.");
  const semanal = f.cadaSemana === true;
  if (semanal && clase !== "chef") return no("Cada semana solo va un chef.", "Only a chef can come every week.");
  const cfg = await valores("catering_dias_adelante", "catering_responder_h");
  let r: Res<{ numero: string }>;
  try {
    r = await tx(async (c): Promise<Res<{ numero: string }>> => {
      await ponerAcceso(c, { usuario: userId });
      await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]);
      const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
      if (ya) return { ok: true, numero: ya.number };
      { const cb = await llaveCambiada(c, userId, f.clave, "evento_privado", negocio); if (cb) return no(cb.es, cb.en); }
      const x = await contexto(c, negocio, ["NEG-FOOD"]);
      if (!x) return no("Este negocio no está disponible.", "This business isn’t available.");
      // nosemgrep: tolatino-sql-con-texto-interpolado — OFRECE es un texto fijo de este archivo
      const a = (await c.query<{ min: number; max: number; dias: number; millas: number; modos: string[]; semanal: boolean }>(`select a.min_personas as min, a.max_personas as max, a.lead_days as dias, a.millas, a.modos, a.cada_semana as semanal from catering_ajustes a where a.business_id = $1 and a.clase = $2 and ${OFRECE}`, [negocio, clase])).rows[0];
      if (!a || !x.cuenta) return no(`${x.name} no lo ofrece en la app por ahora.`, `${x.name} isn’t offering it in the app right now.`);
      if (modo && !a.modos.includes(modo)) return no("Ese negocio no lo hace así. Elige otra forma.", "That business doesn’t do it that way. Choose another option.");
      if (semanal && !a.semanal) return no(`${x.name} no va cada semana. Pídelo para una fecha.`, `${x.name} doesn’t come every week. Request a single date.`);
      if (p < a.min || p > a.max) return no(`${x.name} atiende de ${a.min} a ${a.max} personas.`, `${x.name} serves from ${a.min} to ${a.max} guests.`);
      if (f.fecha < masDias(x.hoy, a.dias) || f.fecha > masDias(x.hoy, cfg.catering_dias_adelante)) return no(a.dias === 1 ? "Pídelo con al menos 1 día de anticipación." : `Pídelo con al menos ${a.dias} días de anticipación.`, a.dias === 1 ? "Request it at least 1 day ahead." : `Request it at least ${a.dias} days ahead.`);
      // El lugar sale de una dirección guardada de esa persona. Las millas las mide la base.
      const d = (await c.query<{ calle: string; apto: string | null; zip: string | null; ciudad: string | null; estado: string | null; ins: string | null; geo: string | null; millas: number | null }>(
        `select d.street as calle, nullif(d.apt, '') as apto, d.zip, coalesce(nullif(d.place, ''), ci.name) as ciudad, coalesce(d.state, ci.state) as estado, nullif(d.instructions, '') as ins, d.geo::text as geo, round((st_distance(d.geo, b.geo_publico) / 1609.344)::numeric, 1)::float as millas
           from user_addresses d left join cities ci on ci.id = d.city_id cross join businesses b where d.id = $1::uuid and d.user_id = $2::uuid and d.removed_at is null and b.id = $3`, [f.direccion, userId, negocio])).rows[0];
      if (!d?.zip || !d.ciudad || !d.estado || d.millas === null) return no("A esa dirección le falta algo. Revísala en tus direcciones y vuelve a elegirla.", "That address is missing something. Check it in your addresses and choose it again.");
      if (d.millas > a.millas) return no(`${x.name} va hasta ${a.millas} millas y ese lugar queda a ${d.millas}.`, `${x.name} goes up to ${a.millas} miles and that place is ${d.millas} away.`);
      if ((await c.query<{ t: number | null }>(`select catering_tasa($1, $2, $3)::float as t`, [negocio, d.estado, d.ciudad])).rows[0]!.t === null) return no(`${x.name} todavía no puede ir a ese lugar.`, `${x.name} can’t go to that location yet.`);
      const L = plat.length ? (await c.query<{ id: string; n: Bi }>(`select i.id::text, i.name as n from catering_platos p join items i on i.id = p.item_id where p.business_id = $1 and p.clase = $2 and p.ofrece and i.status = 'live' and i.sell and i.removed_at is null and ${CONTROL_OK("i")} and i.id = any($3::bigint[])`, [negocio, clase, plat])).rows : [];
      if (L.length !== plat.length) return no("Uno de esos platos ya no está. Revisa lo que elegiste.", "One of those dishes is gone. Check your choices.");
      const tope = await topePersona(c, userId, { id: x.id, name: x.name }, "private_event");
      if (tope) return { ok: false, msg: tope };
      // C21 · En el plan gratis cuenta como un pedido del mes, igual que lo demás (S-43): si no se acepta, la base lo saca del mes.
      const gratis = x.plan === "pro" ? null : x.mes;
      if (gratis) {
        await c.query(`select pg_advisory_xact_lock(hashtextextended('catering-cupo:' || $1, 0))`, [x.id]);
        const g = (await c.query<{ cap: number; usados: number }>(`select cfg_int('free_ops_cap') as cap, (select count(*)::int from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2) as usados`, [x.id, gratis])).rows[0]!;
        if (g.usados >= g.cap) return no(`${x.name} ya no recibe más pedidos en línea este mes.`, `${x.name} can’t take more online orders this month.`);
      }
      const numero = `EP-${(await c.query<{ n: string }>(`select nextval('private_event_seq')::text as n`)).rows[0]!.n}`;
      const op = (await c.query<{ id: string }>(
        `with z as materialized (select vence, abre from plazo_negocio($2, now(), ${ABIERTO_MIN("$10")}, ($4::date + make_interval(mins => $5::int)) at time zone $6, ${PISO_RELOJ("$10")}, false))
         insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, respond_by, answer_from, free_quota_month, client_key, is_test)
         values ($1, 'private_event', $11, $2, $3, 'pending', ($4::date + make_interval(mins => $5::int)) at time zone $6, $7, $8, $9::jsonb, 'app', (select vence from z), (select abre from z), $14, $12, $13) returning id::text`,
        [numero, x.id, userId, f.fecha, m, x.tz, dur, p, JSON.stringify({ catering: clase, platos: L.map((z) => ({ id: z.id, es: z.n.es, en: z.n.en || z.n.es })) }), cfg.catering_responder_h, x.city, f.clave, ENTORNO !== "produccion", gratis])).rows[0]!.id;
      await c.query(`insert into catering_eventos (operation_id, business_id, city_id, clase, modo, zona, estado_lugar, millas, presupuesto_cents, cada_semana) values ($1::bigint, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, [op, x.id, x.city, clase, modo, `${d.ciudad}, ${d.zip}`.slice(0, 80), d.estado, d.millas, pres, semanal]);
      await c.query(`insert into catering_lugar (operation_id, calle, apto, ciudad, zip, instrucciones, geo) values ($1::bigint, $2, $3, $4, $5, $6, $7::geography)`, [op, d.calle.slice(0, 160), d.apto?.slice(0, 40) ?? null, d.ciudad.slice(0, 80), d.zip, d.ins?.slice(0, 300) ?? null, d.geo]);
      if (al.length || an.nota || nota.nota) await c.query(`insert into catering_datos (operation_id, alergenos, alergia_nota, nota) values ($1::bigint, $2::text[], $3, $4)`, [op, al.length ? al : null, an.nota, nota.nota]);
      await ev(c, op, "sent", "user", userId);
      await cerrarLlave(c, userId, f.clave, "evento_privado", negocio, { numero });
      return { ok: true, numero };
    });
  } catch (e) { return deLaBase(e) ?? sinParte("cliente")(e); }
  if (r.ok) await avisarPedida(r.numero).catch(() => undefined);
  return r;
}
async function avisarPedida(numero: string): Promise<void> {
  const s = await verCualquiera(numero);
  if (s?.st !== "pending") return;
  const h = (await db().query<{ h: string }>(`select to_char(respond_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as h from operations where number = $1 and kind = 'private_event'`, [numero])).rows[0]!.h;
  await alNegocio(s, "biz_cat_pide", { hasta: cuando(h, s.tz) });
}
const verCualquiera = (numero: string) => txAcceso({ sistema: "catering" }, (c) => leer(c, { sistema: "catering" }, numero));

/* ── La solicitud, para quien la pidió ── */
export type VistaCatering = { s: Omit<Sol, "id" | "uid" | "pm">; lugar: { calle: string | null; apto: string | null; ciudad: string | null; zip: string | null; instrucciones: string | null } | null; alergias: { alergenos: string[]; nota: string | null }; nota: string | null;
  platos: Bi[]; propuesta: Propuesta | null; acuerdo: Propuesta | null; cambio: Propuesta | null; respondeAntes: string | null; tarjeta: { marca: string | null; l4: string | null } | null; enCamino: boolean; propina: number; propinaHasta: string | null; /* C19 · quién va */ va: { nombre: string; foto: string } | null; devolucion: { camino: number; fallida: number }; motivo: string | null };
export async function verCatering(userId: string, numero: string): Promise<VistaCatering | null> {
  if (!NUM_CAT.test(String(numero))) return null;
  const v = await txAcceso({ usuario: userId }, async (c) => {
    const s = await leer(c, { usuario: userId }, numero);
    if (!s) return null;
    const Q = await propuestas(c, s.id), ult = Q[Q.length - 1] ?? null;
    const x = (await c.query<{ lugar: VistaCatering["lugar"]; al: string[] | null; an: string | null; nota: string | null; platos: Bi[] | null; hasta: string | null; motivo: string | null; propina: number; phasta: string; marca: string | null; l4: string | null; va: VistaCatering["va"] }>(
      `select (select jsonb_build_object('nombre', m.display_name, 'foto', m.photo_url) from business_members m where m.id = e.va_member_id and m.status = 'active' and m.removed_at is null and m.photo_url is not null and o.status in ('confirmed', 'done') and now() < o.scheduled_at + make_interval(mins => o.duration_min) + interval '24 hours') as va, (select jsonb_build_object('calle', l.calle, 'apto', l.apto, 'ciudad', l.ciudad, 'zip', l.zip, 'instrucciones', l.instrucciones) from catering_lugar l where l.operation_id = o.id and l.vaciado_at is null) as lugar, d.alergenos as al, d.alergia_nota as an, d.nota,
              o.details->'platos' as platos, to_char(o.respond_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta, o.details->>'motivo' as motivo,
              coalesce((select sum(p.amount_cents - p.refunded_cents) from payments p where p.operation_id = o.id and p.kind = 'tip' and p.status in ('captured', 'partially_refunded')), 0)::int as propina,
              to_char((o.scheduled_at + make_interval(mins => o.duration_min) + make_interval(days => cfg_int('catering_propina_dias'))) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as phasta, t.marca, t.l4
         from operations o join catering_eventos e on e.operation_id = o.id left join catering_datos d on d.operation_id = o.id left join lateral tarjeta_resumen(e.pm) t on e.pm is not null where o.id = $1::bigint`, [s.id])).rows[0]!;
    return { s, Q, ult, x };
  });
  if (!v) return null;
  const { s, Q, ult, x } = v, { id, uid: _u, pm: _p, ...fuera } = s;
  const camino = !!(await db().query(`select 1 from offsession_charges where kind = 'catering' and ref_id = $1 and status = 'pending'`, [id])).rowCount;
  return { s: fuera, lugar: x.lugar, alergias: { alergenos: x.al ?? [], nota: x.an }, nota: x.nota, platos: x.platos ?? [], propuesta: ult && ult.kind !== "change" && ult.estado === "sent" ? ult : null,
    acuerdo: [...Q].reverse().find((q) => q.estado === "accepted") ?? null, cambio: ult?.kind === "change" && ult.estado === "sent" ? ult : null, respondeAntes: s.st === "pending" ? x.hasta : null,
    tarjeta: x.l4 ? { marca: x.marca, l4: x.l4 } : null, enCamino: camino, va: x.va, propina: x.propina, propinaHasta: s.st === "done" ? x.phasta : null, devolucion: s.st === "cancelled" ? await devolucionesDe(id) : { camino: 0, fallida: 0 }, motivo: x.motivo };
}

/* ── Aceptar: se paga el depósito, o todo si el plazo ya casi llega (C8) ── Un chef de cada semana no lleva depósito (C24): hoy no se cobra nada, salvo que su primera visita ya esté encima. */
export type AceptarIn = { version: number; pm: string; visto: Montos; autoriza: boolean; clave: string };
export async function aceptarCatering(userId: string, numero: string, x: AceptarIn): Promise<Res> {
  if (!NUM_CAT.test(String(numero)) || !UUID.test(String(x?.clave))) return no("No se pudo. Recarga la página.", "That didn’t work. Reload the page.");
  if (typeof x.pm !== "string" || !PM.test(x.pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.", { tarjeta: true });
  const c = await db().connect(), gd = guardia(c);
  let opId = "", ya = false, sinCobro = false, suya: Retenida | null = null;
  const fuera = async <T,>(r: T): Promise<T> => { await c.query("rollback"); return r; };
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId });
    const s = await leer(c, { usuario: userId }, numero, true);
    if (!s) return await fuera(NO_EXISTE);
    opId = s.id;
    const Q = await propuestas(c, s.id), q = Q[Q.length - 1];
    // Doble toque o dos teléfonos: la primera ya la confirmó con esta versión.
    if (s.st === "confirmed" && q && q.kind !== "change" && q.v === x.version && q.estado === "accepted") { ya = true; return await fuera({ ok: true as const }); }
    { const cb = await llaveCambiada(c, userId, x.clave, "evento_privado_ok", numero); if (cb) return await fuera(no(cb.es, cb.en)); }
    if (s.st !== "change_proposed" || !q || q.kind === "change") return await fuera(CAMBIO);
    if (q.v !== x.version) return await fuera(no("Te mandaron una propuesta más nueva. Mírala antes de aceptar.", "There is a newer proposal. Check it before accepting.", { cambio: true }));
    if (q.estado !== "sent") return await fuera(no("Esta propuesta ya venció. No se cobró nada.", "This proposal expired. Nothing was charged.", { cambio: true }));
    // Solo el monto que la persona tiene a la vista. Si el plazo se acercó mientras miraba, primero se lo decimos.
    const v = montoVisto(x.visto, { total: q.total, deposito: q.hoyPaga });
    if (!v.vale) return await fuera({ ok: false as const, msg: v.msg, cambio: true as const });
    const falta = q.total - q.hoyPaga;
    if (s.semanal && x.autoriza !== true) return await fuera(no(`Falta tu permiso para cobrar ${usd(q.total)} por cada visita.`, `We need your permission to charge ${usd(q.total)} for each visit.`));
    if (falta > 0 && x.autoriza !== true) return await fuera(no(`Falta tu permiso para cobrar ${usd(falta)} en su fecha.`, `We need your permission to charge ${usd(falta)} on its date.`));
    const k = await contexto(c, s.biz, ["NEG-FOOD"]);
    if (!k) return await fuera({ ok: false as const, msg: textoParte("negocio", "cliente") });
    if (!k.cuenta) return await fuera(no("El negocio no puede cobrar ahora. Escríbele por Mensajes; no se cobró nada.", "The business can’t take payments right now. Write them in Messages; nothing was charged."));
    if (!(await c.query<{ si: boolean }>(`select catering_permiso($1, $2) and flag_en_ciudad(catering_flag($2), $3) as si`, [s.biz, s.clase, s.city])).rows[0]!.si) return await fuera(no("Este negocio no puede dar este servicio ahora. No se cobró nada.", "This business can’t provide this service right now. Nothing was charged."));
    const tv = await tarjetaParaCobrar(userId, x.pm);
    if (!tv.ok) return await fuera({ ok: false as const, msg: tv.mensaje, tarjeta: true as const });
    let pi: string | null = null;
    if (q.hoyPaga > 0) {
      const fee = (await c.query<{ f: number }>(`select catering_comision($1::int) as f`, [q.hoyPaga])).rows[0]!.f;
      const cliente = await pasarela.cliente(userId, x.pm).catch(() => null), idem = `cat-${numero}-${x.pm.slice(-24)}`;
      const ret = await pasarela.retener({ centavos: q.hoyPaga, comision: fee, destino: k.cuenta, pm: x.pm, cliente, idem: `cat-${numero}-${x.pm.slice(-24)}`, usuario: { id: userId, negocio: s.biz, ciudad: s.city }, meta: { catering: numero, business_id: s.biz } });
      if (!ret.ok) { const d = alNoRetener(ret, { es: "No se cobró nada; la propuesta sigue.", en: "Nothing was charged; the proposal still stands." }); return await fuera(no(d.es, d.en, { tarjeta: true })); }
      suya = { pi: ret.pi, que: { es: "Evento con comida (se retuvo el pago y la aceptación no se guardó)", en: "Food event (payment held and the acceptance was not saved)" }, monto: q.hoyPaga, persona: userId, negocio: s.biz, ciudad: s.city, llave: idem };
      if (ret.estado === "accion") { await c.query("rollback"); return bancoPide(ret, suya); }
      await gd.tomar(suya);
      await registrarRetencion(c, { opId: s.id, userId, negocio: s.biz, city: s.city, total: q.hoyPaga, comision: fee, r: ret, pm: x.pm, kind: "deposit" });
      pi = ret.pi;
    }
    await c.query(`insert into catering_aceptaciones (propuesta_id, operation_id, city_id, kind, user_id, payment_id) values ($1::bigint, $2::bigint, $3, $4, $5::uuid, (select id from payments where stripe_payment_intent = $6 and operation_id = $2::bigint))`, [q.id, s.id, s.city, q.kind, userId, pi]);
    await c.query(`update operations o set status = 'confirmed', status_detail = null, scheduled_at = q.starts_at, duration_min = q.duration_min, party_size = q.party_size, (subtotal_cents, tax_cents, total_cents, deposit_cents) = (q.subtotal_cents, q.tax_cents, q.total_cents, q.deposit_cents),
        confirmed_at = now(), respond_by = null, updated_at = now() from catering_propuestas q where o.id = $1::bigint and q.id = $2::bigint`, [s.id, q.id]);
    await c.query(`update catering_eventos e set plazo_dias = q.plazo_dias, plazo_at = q.plazo_at, pm = $3, autorizo_at = case when $4::boolean then now() end, resto = case when $4::boolean then 'por_cobrar' else 'pagado' end from catering_propuestas q where e.operation_id = $1::bigint and q.id = $2::bigint`, [s.id, q.id, x.pm, falta > 0]);
    if (s.semanal) await naceSemana(c, { op: s.id, propuesta: q.id, userId, biz: s.biz, city: s.city, pm: x.pm, dia: q.ymd });
    await ev(c, s.id, "quote_ok", "user", userId, { es: `Aceptó la propuesta ${q.v}: total ${usd(q.total)}, hoy ${usd(q.hoyPaga)}`, en: `Accepted proposal ${q.v}: total ${usd(q.total)}, today ${usd(q.hoyPaga)}` });
    await cerrarLlave(c, userId, x.clave, "evento_privado_ok", numero, { numero });
    if (pi) await porDecir(c, opId);
    sinCobro = !pi;
    await gd.guardar();
  } catch (e) {
    await gd.fallo();
    const b = deLaBase(e);
    if (b) return b;
    const f = textoParteFuera(e, "cliente");
    if (f) return { ok: false, msg: f };
    throw e;
  } finally { c.release(); }
  if (ya) return { ok: true };
  if (sinCobro) { await decirSemanal(numero).catch(() => undefined); return { ok: true }; }
  await cobrarYDecir(opId, () => cobrarOperacion(opId), async (d) => {
    const s = await verCualquiera(numero);
    if (!s) return;
    await alCliente(s, "cat_ok", { dinero: d.cliente });
    await alNegocio(s, "biz_cat_ok", { dinero: d.negocio });
  });
  return { ok: true };
}

/* ── Cambios (C11 y C12) ── */
export async function pedirCambioCatering(userId: string, numero: string, f: { nota: string; personas?: number | null; fecha?: string | null; m?: number | null }): Promise<Res> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  const nota = notaLinea(f?.nota, 300), p = f?.personas == null ? null : ent(f.personas, 1, 1000), m = f?.m == null ? null : HORA(f.m), fecha = f?.fecha && YMD.test(String(f.fecha)) ? String(f.fecha) : null;
  if (!nota.ok) return nota;
  if (!nota.nota || nota.nota.length < 4) return no("Escribe qué quieres cambiar.", "Write what you want to change.");
  if ((f.personas != null && p === null) || (f.m != null && m === null) || (f.fecha && !fecha)) return no("Revisa las personas, la fecha y la hora.", "Check the guests, date and time.");
  let s: Sol | null = null;
  try {
    const r = await txAcceso({ usuario: userId }, async (c): Promise<Res> => {
      s = await leer(c, { usuario: userId }, numero, true);
      if (!s) return NO_EXISTE;
      const conf = s.st === "confirmed";
      if (!(s.st === "change_proposed" || conf) || ["change_req", "change_quote"].includes(s.det ?? "")) return CAMBIO;
      if (conf && s.resto !== "por_cobrar") return no("Ya pagaste todo, así que este evento no se cambia. Si hace falta, cancélalo gratis antes del plazo y pide otro.", "You already paid in full, so this event can’t be changed. If you need to, cancel it for free before the deadline and request another.");
      await c.query(`insert into catering_cambios (operation_id, city_id, party_size, starts_at, user_id) values ($1::bigint, $2, $3, case when $4::date is null then null else ($4::date + make_interval(mins => $5::int)) at time zone $6 end, $7::uuid)`, [s.id, s.city, p, fecha ?? (m !== null ? s.ymd : null), m ?? s.m, s.tz, userId]);
      await c.query(`update operations set status_detail = $2, updated_at = now() where id = $1::bigint`, [s.id, conf ? "change_req" : "counter"]);
      await ev(c, s.id, conf ? "change_asked" : "counter", "user", userId, { es: "Pidió un cambio", en: "Asked for a change" });
      return { ok: true };
    });
    if (!r.ok || !s) return r;
  } catch (e) { const b = deLaBase(e); if (b) return b; throw e; }
  // Lo que escribió va por Mensajes, donde ya se conversa con el negocio.
  const v = s as Sol, dia = fecha ? `${diaEvp(fecha, true)}. ` : "";
  await (await import("./mensajes")).enviarCliente(userId, v.biz, `${p ? `${p} personas. ` : ""}${dia}${nota.nota}`, numero).catch(() => undefined);
  await alNegocio(v, "biz_cat_cambio", {}, `biz_cat_cambio:${numero}:${Date.now()}`);
  return { ok: true };
}
export async function aceptarCambioCatering(userId: string, numero: string, version: number, visto: Montos): Promise<Res> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  try {
    const r = await txAcceso({ usuario: userId }, async (c): Promise<Res> => {
      const s = await leer(c, { usuario: userId }, numero, true);
      if (!s) return NO_EXISTE;
      const Q = await propuestas(c, s.id), q = Q[Q.length - 1];
      if (s.st === "confirmed" && q?.kind === "change" && q.v === version && q.estado === "accepted") return { ok: true };
      if (s.st !== "confirmed" || s.det !== "change_quote" || q?.kind !== "change" || q.v !== version || q.estado !== "sent") return CAMBIO;
      const v = montoVisto(visto, { total: q.total });
      if (!v.vale) return { ok: false, msg: v.msg, cambio: true };
      if ((await c.query(`select 1 from offsession_charges where kind = 'catering' and ref_id = $1 and status = 'pending'`, [s.id])).rowCount) return no("Se está cobrando el resto de este evento. Vuelve a mirar en unos minutos.", "This event’s balance is being charged. Check again in a few minutes.");
      await c.query(`insert into catering_aceptaciones (propuesta_id, operation_id, city_id, kind, user_id) values ($1::bigint, $2::bigint, $3, 'change', $4::uuid)`, [q.id, s.id, s.city, userId]);
      await c.query(`update operations o set status_detail = null, scheduled_at = q.starts_at, duration_min = q.duration_min, party_size = q.party_size, (subtotal_cents, tax_cents, total_cents) = (q.subtotal_cents, q.tax_cents, q.total_cents), updated_at = now() from catering_propuestas q where o.id = $1::bigint and q.id = $2::bigint`, [s.id, q.id]);
      // Otro monto u otra fecha: el aviso del cobro se da de nuevo.
      await c.query(`update catering_eventos e set plazo_at = q.plazo_at, resto_avisado_at = null from catering_propuestas q where e.operation_id = $1::bigint and q.id = $2::bigint`, [s.id, q.id]);
      if (q.total === s.pagado) await c.query(`update catering_eventos set resto = 'pagado' where operation_id = $1::bigint`, [s.id]);
      await ev(c, s.id, "change_ok", "user", userId, { es: `Aceptó el cambio ${q.v}: total ${usd(q.total)}`, en: `Accepted change ${q.v}: total ${usd(q.total)}` });
      return { ok: true };
    });
    if (!r.ok) return r;
  } catch (e) { const b = deLaBase(e); if (b) return b; throw e; }
  const s = await verCualquiera(numero);
  if (s) await alNegocio(s, "biz_cat_cambio_ok", {}, `biz_cat_cambio_ok:${numero}:${version}`);
  return { ok: true };
}
export async function dejarComoEstaba(userId: string, numero: string): Promise<Res> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  let s: Sol | null = null;
  const r = await txAcceso({ usuario: userId }, async (c): Promise<Res> => {
    s = await leer(c, { usuario: userId }, numero, true);
    if (!s) return NO_EXISTE;
    if (s.st !== "confirmed" || !["change_req", "change_quote"].includes(s.det ?? "")) return CAMBIO;
    await c.query(`update operations set status_detail = null, updated_at = now() where id = $1::bigint`, [s.id]);
    await ev(c, s.id, "change_rejected", "user", userId, { es: "Siguió como estaba", en: "Kept it as it was" });
    return { ok: true };
  });
  if (r.ok && s) await alNegocio(s, "biz_cat_cambio_no", {}, `biz_cat_cambio_no:${numero}:${Date.now()}`);
  return r;
}

/* ── Retirar, «No, gracias» y cancelar (C5, C9, C10) ── visto: lo que la hoja dijo que se pierde, en centavos. Si ahora se perdería otra cosa, no se cancela y se enseña. */
export async function cancelarCatering(userId: string, numero: string, visto: number): Promise<Res<{ pierde: number }>> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  const s0 = await txAcceso({ usuario: userId }, (c) => leer(c, { usuario: userId }, numero));
  if (!s0) return NO_EXISTE;
  if (s0.st === "confirmed") return cerrarCatering(numero, { por: "cliente", userId, visto });
  let s: Sol | null = null;
  const r = await txAcceso({ usuario: userId }, async (c): Promise<Res<{ pierde: number }>> => {
    s = await leer(c, { usuario: userId }, numero, true);
    if (!s || !["pending", "change_proposed"].includes(s.st)) return CAMBIO;
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = 'user', cancelled_at = now(), cancel_reason = $2, respond_by = null, updated_at = now() where id = $1::bigint`, [s.id, s.st === "pending" ? "solicitud" : "propuesta_no"]);
    await ev(c, s.id, s.st === "pending" ? "cancelled" : "quote_no", "user", userId);
    return { ok: true, pierde: 0 };
  });
  if (r.ok && s) await alNegocio(s, (s as Sol).st === "pending" ? "biz_cat_vence" : "biz_cat_no", { porque: { es: "La persona la retiró.", en: "The customer withdrew it." } });
  return r;
}
/* Lo que pasaría al cancelar ahora, para la hoja (el servidor lo vuelve a mirar al cancelar). */
export async function alCancelar(userId: string, numero: string): Promise<{ vuelve: number; pierde: number } | null> {
  const s = await txAcceso({ usuario: userId }, (c) => leer(c, { usuario: userId }, numero));
  if (!s) return null;
  const { pierdeAhora } = await import("./catering-cobro"), pierde = await tx((c: PoolClient) => pierdeAhora(c, s));
  return { vuelve: Math.max(0, s.pagado - pierde), pierde };
}
export type { Sol };
