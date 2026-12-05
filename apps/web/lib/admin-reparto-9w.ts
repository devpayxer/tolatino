import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { costoLlamadas, llamadasDelTramo, type LlamadaVista } from "./llamada";
import { costoConnect } from "./repartidor-dinero";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9w-9b · Lo que leen las pantallas del Super Admin para las funciones del reparto que ya existían (9w-2, 9w-4, 9w-5, 9w-6): el detalle del envío con sus tramos
   (la línea de la búsqueda, las llamadas, lo soltado antes de recoger, los cobros), los pagos fallidos, los Costos del mes (Connect y llamadas), lo que espera
   una persona del equipo en Papeles y Antecedentes, y los tramos de un repartidor (para un reclamo). TODO es lectura salvo `anotar` (la nota de quien revisa,
   en la auditoría): cada cambio de dinero, de papeles o de despacho lo hace su función de siempre, con su permiso, su motivo y su auditoría. El servidor
   decide: ciudad del rol y permiso en cada lectura; la pantalla solo muestra. Nunca un teléfono, una dirección ni el archivo de un documento. */
type Bi = { es: string; en: string };
const ID = /^[0-9]{1,18}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const ciudades = (s: Staff) => (s.cities.length ? s.cities : null);
const nombre = (a: string, b: string) => `coalesce(nullif(trim(coalesce(${a}, '') || ' ' || left(coalesce(${b}, ''), 1)), ''), '—')`;

/* ════════════════════ Envíos y Mandao ════════════════════ */
export type FilaEnvio = { numero: string; servicio: "envio" | "mandao"; tipo: string; ciudad: string; negocio: string | null; creado: string; estados: string[]; cursor: string };
export const POR_PAGINA_ENVIOS = 25;
export async function listaEnvios(s: Staff, q: string | null, antes: string | null): Promise<{ filas: FilaEnvio[]; mas: string | null }> {
  if (!s.puede("tx", "ver")) return { filas: [], mas: null };
  const num = q && /^[A-Za-z0-9-]{2,24}$/.test(q.trim()) ? q.trim().replace(/^#/, "") : null;
  const cur = antes && ID.test(antes) ? antes : null;
  const r = await db().query<FilaEnvio & { op: string }>(
    `select o.id::text as op, o.number as numero, sh.service as servicio, sh.type as tipo, sh.city_id as ciudad, b.name as negocio, ${ISO("sh.created_at")} as creado,
            array(select l.status from delivery_legs l where l.operation_id = o.id order by l.seq) as estados
       from shipments sh join operations o on o.id = sh.operation_id left join businesses b on b.id = sh.business_id
      where ($1::text[] is null or sh.city_id = any($1::text[])) and ($2::text is null or o.number = $2) and ($3::bigint is null or o.id < $3::bigint)
      order by o.id desc limit $4`, [ciudades(s), num, cur, POR_PAGINA_ENVIOS + 1]);
  const filas = r.rows.slice(0, POR_PAGINA_ENVIOS).map(({ op, ...x }) => ({ ...x, cursor: op }));
  return { filas, mas: r.rows.length > POR_PAGINA_ENVIOS ? filas[filas.length - 1]!.cursor : null };
}

export type Busqueda = { id: string; inicio: string; vence: string; fin: string | null; resultado: string | null;
  ofrecidos: { oferta: string; fase: string | null; ronda: number | null; repartidor: string; eta: number | null; resultado: string | null; motivo: string | null; decidido: string | null }[] };
export type EventoTramo = { id: string; de: string | null; a: string; quien: string; papel: string; en: string; nota: string | null; suelta: boolean };
export type CobroTramo = { id: string; clase: string; monto: number; devuelto: number; estado: string; repartidor: string | null; simulado: boolean };
export type TramoAdmin = {
  id: string; seq: number; estado: string; desde: string; repartidor: string | null; repartidorId: string | null; pagoRepartidor: number | null; cargoCliente: number | null;
  busquedas: Busqueda[]; eventos: EventoTramo[]; cobros: CobroTramo[]; llamadas: LlamadaVista[]; puedeQuitar: boolean;
};
export type Envio = {
  numero: string; servicio: "envio" | "mandao"; tipo: string; ciudad: string; negocio: string | null; creado: string; tramos: TramoAdmin[];
  suyo: boolean; puede: { devolver: boolean; quitar: boolean; llamadas: boolean };
};
export const PASOS_QUITABLES = new Set(["searching", "offered", "accepted", "at_pickup"]);

/* El detalle del envío por su número, solo de las ciudades del rol. Sin permiso de Transacciones › ver, nada. */
export async function envioDe(s: Staff, numero: string): Promise<Envio | null> {
  if (!s.puede("tx", "ver") || !/^[A-Za-z0-9-]{2,24}$/.test(String(numero ?? ""))) return null;
  const e = (await db().query<{ op: string; servicio: "envio" | "mandao"; tipo: string; ciudad: string; negocio: string | null; negocioId: string | null; pide: string; creado: string }>(
    `select o.id::text as op, sh.service as servicio, sh.type as tipo, sh.city_id as ciudad, b.name as negocio, sh.business_id as "negocioId", sh.requested_by::text as pide, ${ISO("sh.created_at")} as creado
       from shipments sh join operations o on o.id = sh.operation_id left join businesses b on b.id = sh.business_id
      where o.number = $1 and ($2::text[] is null or sh.city_id = any($2::text[]))`, [numero, ciudades(s)])).rows[0];
  if (!e) return null;
  const L = (await db().query<{ id: string; seq: number; estado: string; desde: string; repartidor: string | null; repartidorId: string | null; pago: number | null; cargo: number | null; usuario: string | null }>(
    `select l.id::text, l.seq, l.status as estado, ${ISO("l.status_at")} as desde, d.display_name as repartidor, d.id::text as "repartidorId", q.driver_pay_cents as pago, q.customer_fee_cents as cargo, d.user_id::text as usuario
       from delivery_legs l left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') left join delivery_quotes q on q.id = l.quote_id
      where l.operation_id = $1::bigint order by l.seq`, [e.op])).rows;
  const personas = [e.pide, ...L.map((l) => l.usuario)];
  const marca = { suya: await esSuPersona(db(), s.id, ...personas), suyo: await esSuNegocio(db(), s.id, e.negocioId) };
  const suyo = marca.suya || marca.suyo;
  const aprobar = s.puede("tx", "aprobar") && !suyo;
  const tramos: TramoAdmin[] = [];
  for (const l of L) {
    const [bus, ev, co, ll] = await Promise.all([
      db().query<{ id: string; inicio: string; vence: string; fin: string | null; resultado: string | null }>(
        `select id::text, ${ISO("started_at")} as inicio, ${ISO("deadline_at")} as vence, ${ISO("ended_at")} as fin, outcome as resultado from delivery_searches where leg_id = $1::bigint order by delivery_searches.id desc limit 5`, [l.id]),
      db().query<{ id: string; de: string | null; a: string; quien: string; papel: string; en: string; nota: string | null }>(
        `select e.id::text, e.from_status as de, e.to_status as a, ${nombre("u.first_name", "u.last_name")} as quien, e.actor_role as papel, ${ISO("e.at")} as en, e.note as nota
           from delivery_leg_events e left join users u on u.id = e.actor_id where e.leg_id = $1::bigint order by e.id desc limit 12`, [l.id]),
      db().query<CobroTramo>(
        `select c.id::text, c.kind as clase, c.amount_cents as monto, c.refunded_cents as devuelto, c.status as estado, d.display_name as repartidor, c.simulated as simulado
           from leg_charges c left join delivery_drivers d on d.user_id = c.driver_user and d.kind = 'independent' where c.leg_id = $1::bigint order by c.id`, [l.id]),
      llamadasDelTramo(s, l.id),
    ]);
    const ofr = bus.rows.length
      ? (await db().query<{ busqueda: string; oferta: string; fase: string | null; ronda: number | null; repartidor: string; eta: number | null; resultado: string | null; motivo: string | null; decidido: string | null }>(
        `select o.search_id::text as busqueda, t.offer_id::text as oferta, o.phase as fase, o.round as ronda, coalesce(d.display_name, '—') as repartidor, t.eta_s as eta, t.outcome as resultado, t.reason as motivo, ${ISO("t.decided_at")} as decidido
           from delivery_offer_targets t join delivery_offers o on o.id = t.offer_id join delivery_drivers d on d.id = t.driver_id and (d.business_id is not null or d.kind = 'independent')
          where o.search_id = any($1::bigint[]) order by t.offer_id, t.driver_id`, [bus.rows.map((b) => b.id)])).rows
      : [];
    tramos.push({
      id: l.id, seq: l.seq, estado: l.estado, desde: l.desde, repartidor: l.repartidor, repartidorId: l.repartidorId, pagoRepartidor: l.pago, cargoCliente: l.cargo,
      busquedas: bus.rows.map((b) => ({ ...b, ofrecidos: ofr.filter((x) => x.busqueda === b.id).map(({ busqueda: _b, ...x }) => x) })),
      // «Soltó antes de recoger»: el repartidor la devolvió a «buscando» desde aceptado o en la recogida; es una línea con su motivo, NO una sanción.
      eventos: ev.rows.map((x) => ({ ...x, suelta: x.papel === "driver" && x.a === "searching" && (x.de === "accepted" || x.de === "at_pickup") })),
      cobros: co.rows, llamadas: ll, puedeQuitar: aprobar && PASOS_QUITABLES.has(l.estado),
    });
  }
  return { numero, servicio: e.servicio, tipo: e.tipo, ciudad: e.ciudad, negocio: e.negocio, creado: e.creado, tramos, suyo, puede: { devolver: aprobar, quitar: aprobar, llamadas: s.puede("tx", "ver") } };
}

/* ════════════════════ Dinero de los repartidores ════════════════════ */
export type PagoFallido = { id: string; repartidorId: string; repartidor: string; clase: "weekly" | "instant"; monto: number; cargo: number; estado: string; codigo: string | null; fallo: string | null; revertido: string | null; ciudad: string };
export async function pagosFallidos(s: Staff): Promise<{ filas: PagoFallido[]; enCamino: number }> {
  if (!s.puede("tx", "ver")) return { filas: [], enCamino: 0 };
  const [f, c] = await Promise.all([
    db().query<PagoFallido>(
      `select p.id::text, p.user_id::text as "repartidorId", ${nombre("u.first_name", "u.last_name")} as repartidor, p.kind as clase, p.amount_cents as monto, p.fee_cents as cargo, p.status as estado,
              p.failure_code as codigo, ${ISO("p.failed_at")} as fallo, ${ISO("p.reversed_at")} as revertido, p.city_id as ciudad
         from driver_payouts p join users u on u.id = p.user_id
        where (p.status = 'failed' or p.failed_at is not null) and ($1::text[] is null or p.city_id = any($1::text[])) order by p.failed_at desc nulls last, p.id desc limit 30`, [ciudades(s)]),
    db().query<{ n: number }>(`select count(*)::int as n from driver_payouts p where p.status in ('created', 'in_transit') and ($1::text[] is null or p.city_id = any($1::text[]))`, [ciudades(s)]),
  ]);
  return { filas: f.rows, enCamino: c.rows[0]!.n };
}

export type Costos = { connect: { cuentas: number; pagos: number; instante: number; costo: number; tope: number }; llamadas: { llamadas: number; costo: number; tope: number } };
/* Lo estimado del mes (Connect y la llamada oculta). Son costos de la plataforma entera, no de una ciudad: solo con Transacciones › ver. */
export async function costosDelMes(s: Staff): Promise<Costos | null> {
  if (!s.puede("tx", "ver")) return null;
  const [connect, llamadas] = await Promise.all([costoConnect(), costoLlamadas()]);
  return { connect, llamadas };
}

/* Los tramos de un repartidor (para elegir de cuál es un reclamo): los últimos con un cobro suyo. */
export async function tramosDeRepartidor(s: Staff, userId: string): Promise<{ id: string; numero: string; en: string; monto: number }[]> {
  if (!s.puede("tx", "ver") || !UUID.test(String(userId))) return [];
  return (await db().query<{ id: string; numero: string; en: string; monto: number }>(
    `select c.leg_id::text as id, o.number as numero, ${ISO("c.captured_at")} as en, c.driver_cents as monto
       from leg_charges c join delivery_legs l on l.id = c.leg_id join operations o on o.id = l.operation_id
      where c.driver_user = $1::uuid and c.status in ('captured', 'partially_refunded', 'refunded') and ($2::text[] is null or c.city_id = any($2::text[])) order by c.id desc limit 15`, [userId, ciudades(s)])).rows;
}

/* ════════════════════ Papeles y antecedentes ════════════════════ */
export type AntecedenteFila = { id: string; persona: string; personaId: string; ciudad: string; estado: string; resultado: string | null; previo: string | null; espera: string | null; esperaTermino: boolean;
  disputa: string | null; disputaCerrada: string | null; revisado: string | null; suya: boolean };
/* Lo que espera una decisión en Confianza (conf:ver): «consider» (aprobar o empezar la decisión adversa) y las adversas con disputa (aprobar o el aviso final).
   Solo estado y fechas: nunca el reporte. */
export async function antecedentesPorDecidir(s: Staff): Promise<AntecedenteFila[]> {
  if (!s.puede("conf", "ver")) return [];
  const r = await db().query<Omit<AntecedenteFila, "suya">>(
    `select c.id::text, c.user_id::text as "personaId", p.display_name as persona, c.city_id as ciudad, c.status as estado, c.result as resultado, ${ISO("c.pre_adverse_at")} as previo,
            ${ISO("c.adverse_wait_until")} as espera, coalesce(c.adverse_wait_until <= now(), false) as "esperaTermino", ${ISO("c.disputed_at")} as disputa,
            ${ISO("c.dispute_closed_at")} as "disputaCerrada", c.revised_result as revisado
       from driver_background_checks c join driver_profiles p on p.user_id = c.user_id
      where (c.status = 'consider' or (c.status = 'adverse_pending' and c.disputed_at is not null)) and ($1::text[] is null or c.city_id = any($1::text[]))
      order by c.created_at, c.id limit 50`, [ciudades(s)]);
  const out: AntecedenteFila[] = [];
  for (const x of r.rows) out.push({ ...x, suya: await esSuPersona(db(), s.id, x.personaId) });
  return out;
}

/* La nota de quien revisa un papel o decide una verificación: el motivo va a la auditoría con la acción que ya hizo su función. */
export async function anotar(s: Staff, accion: string, userId: string, ciudad: string | null, motivo: string): Promise<void> {
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (m.length < 3 || !UUID.test(userId)) return;
  await tx(async (c) => { await auditar(c, { actor: s.id, action: accion, targetKind: "user", targetId: userId, city: ciudad, reason: m }); });
}
/* La ciudad de un documento o de una verificación (para la nota). */
export async function ciudadDe(clase: "documento" | "verificacion", id: string): Promise<{ usuario: string; ciudad: string } | null> {
  if (!ID.test(String(id))) return null;
  const t = clase === "documento" ? "driver_documents" : "driver_background_checks";
  const r = (await db().query<{ usuario: string; ciudad: string }>(`select user_id::text as usuario, city_id as ciudad from ${t} where id = $1::bigint`, [id])).rows[0];
  return r ?? null;
}

/* Las partes de un tramo (quien lo pidió, quien lo lleva y el negocio): el equipo no actúa sobre lo suyo, y cada acción lo pregunta con esSuPersona y esSuNegocio. */
export async function partesDelTramo(tramo: string): Promise<{ pide: string; usuario: string | null; negocio: string | null } | null> {
  if (!ID.test(String(tramo))) return null;
  return (await db().query<{ pide: string; usuario: string | null; negocio: string | null }>(
    `select sh.requested_by::text as pide, d.user_id::text as usuario, sh.business_id as negocio from delivery_legs l join shipments sh on sh.operation_id = l.operation_id
       left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') where l.id = $1::bigint`, [tramo])).rows[0] ?? null;
}
export type { LlamadaVista, Bi };
