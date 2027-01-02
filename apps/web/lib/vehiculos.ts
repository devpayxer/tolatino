import "server-only";
import { CITA_APROBADO, CITA_DESDE, CITA_HASTA } from "./cita-precio";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { MARCAS } from "./catalogo-auto-comun";
import { anioCoincide, limpiarVin, vinValido } from "./autos-comun";
import { normalizarMedida } from "./oficios-texto";

/* 21 dic · Auto, mandato D (D-1 Base; docs/diseno/plan/auto-d.md y sus 24 cambios) · Los vehículos de la persona, su millaje, sus servicios propios y
   sus recordatorios. Es la ÚNICA puerta de escritura de user_vehicles, vehicle_odometer, vehicle_services y vehicle_reminders (fuera de aquí solo
   leen los lectores que ya existían: guardián vehiculoSoloSuyo). Las cuatro tablas van SIN RLS (cambio 1): cada consulta lleva «user_id = $» de la
   sesión, y un id de otra persona es «no existe». Agregar, editar, quitar y elegir toman el candado de la persona (cambio 18): nunca quedan dos o
   ningún predeterminado. El negocio nunca lee de aquí: registrarMillaje del taller resuelve el vehículo por SU cita y no devuelve nada (cambio 5). */

export type Vehiculo = { id: string; year: number; make: string; model: string; mileage: number | null; size: string; tire: string | null; def: boolean;
  /* B3 · placa y VIN, opcionales (los pide el perfil de algunos servicios; con ellos el taller da con la pieza exacta). */
  placa: string | null; vin: string | null };
export type VehiculoIn = { year: number; make: string; model: string; mileage?: number | null; size: string; tire?: string | null; placa?: string | null; vin?: string | null };
type Bi = { es: string; en: string };
export type ResVeh = { ok: true; id: string } | { ok: false; msg: Bi };

/* Carro · SUV o pickup · van o 3 filas · moto · camión o diésel · casa rodante · tráiler (0503). La van cuenta como «s» para el tipo. */
export const TAMANOS = ["c", "s", "v", "m", "d", "r", "t"] as const;
export const MAX_VEHICULOS = 10;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const esId = (x: unknown): x is string => typeof x === "string" && UUID_RE.test(x);
const MILLAS_MAX = 2_000_000;
const COLS = `id::text, year, make, model, mileage, size, tire_size as tire, is_default as def, plate as placa, vin`;

type Limpio = { year: number; make: string; model: string; mi: number | null; size: string; vt: string; tire: string | null; placa: string | null; vin: string | null };
/* La validación ÚNICA (crear y editar; regla 3 del plan). La base repite los límites (0048, 0487, 0503). */
export function validarVehiculo(p: VehiculoIn): { ok: true; v: Limpio } | { ok: false; msg: Bi } {
  const year = Math.round(Number(p?.year)), make = String(p?.make ?? ""), model = String(p?.model ?? "").replace(/\s+/g, " ").trim().slice(0, 40), size = String(p?.size ?? "");
  if (!(year >= 1950 && year <= new Date().getFullYear() + 1)) return { ok: false, msg: { es: "Elige el año.", en: "Pick the year." } };
  if (!MARCAS.some((m) => m[0] === make)) return { ok: false, msg: { es: "Elige la marca.", en: "Pick the make." } };
  if (model.length < 1) return { ok: false, msg: { es: "Escribe el modelo.", en: "Type the model." } };
  if (!(TAMANOS as readonly string[]).includes(size)) return { ok: false, msg: { es: "Elige el tipo de vehículo.", en: "Pick the vehicle type." } };
  const mi = p?.mileage == null || p.mileage === ("" as never) ? null : Math.round(Number(p.mileage));
  if (mi != null && !(mi >= 0 && mi <= MILLAS_MAX)) return { ok: false, msg: { es: "Revisa el millaje.", en: "Check the mileage." } };
  const tire = normalizarMedida(p?.tire ?? null);
  if (tire === false) return { ok: false, msg: { es: "Revisa la medida de las gomas: 225/65R17.", en: "Check the tire size: 225/65R17." } };
  // B3 · Placa y VIN opcionales, validados aquí (la base repite los dos límites: 0487). Vacíos = no se guardan.
  const placa = String(p?.placa ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "") || null, vin = limpiarVin(String(p?.vin ?? "")) || null;
  if (placa && !(placa.length >= 2 && placa.length <= 10)) return { ok: false, msg: { es: "Revisa la placa (de 2 a 10 letras y números).", en: "Check the plate (2 to 10 letters and numbers)." } };
  if (vin && !vinValido(vin)) return { ok: false, msg: { es: "Ese VIN no es válido. Revisa los 17 caracteres.", en: "That VIN is not valid. Check the 17 characters." } };
  return { ok: true, v: { year, make, model, mi, size, vt: size === "v" ? "s" : size, tire, placa, vin } };
}
/* El VIN dice el año del modelo (letra 10; antes de 1981 no): la misma cuenta que el carro en venta (anioCoincide). No se compara en casa rodante, tráiler ni camión
   (el VIN es del chasis, a veces de un año antes) ni al editar otra cosa de uno que ya estaba así. No se dice qué año es: la letra se repite cada 30. */
export function vinDeOtroAnio(v: { year: number; vin: string | null; size: string }, antes?: { year: number; vin: string | null }): { ok: false; msg: Bi } | null {
  if (!v.vin || (antes && antes.vin === v.vin && antes.year === v.year) || ["r", "t", "d"].includes(v.size) || anioCoincide(v.vin, v.year)) return null;
  return { ok: false, msg: { es: `Ese VIN no es de un vehículo ${v.year}. Revisa el año o el VIN.`, en: `That VIN is not from a ${v.year} vehicle. Check the year or the VIN.` } };
}

/* El candado de la persona (cambio 18). Revisión de D (hallazgo 3): TODO camino que escribe el millaje o los recordatorios lo toma ANTES de tocar una fila
   (agregar, editar, quitar, elegir, registrarMillaje, y en lib/recordatorios-veh.ts alEntregar, «Ya lo hice», crearPropio y recordarmelo): con el mismo
   orden en todos (cita → persona, nunca al revés), un «Ya lo hice» y una entrega a la vez esperan en fila en vez de abortar uno de los dos. */
export const candado = (c: Pick<PoolClient, "query">, userId: string) => c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`veh:${userId}`]);
/* Un solo predeterminado entre los vivos: el que ya lo era (el más reciente si hay dos, p. ej. tras una fusión: cambio 8) o, si ninguno, el más reciente. */
async function unPredeterminado(c: PoolClient, userId: string) {
  await c.query(`update user_vehicles v set is_default = (v.id = x.id), updated_at = now()
                   from (select u.id from user_vehicles u where u.user_id = $1 and u.removed_at is null order by u.is_default desc, u.created_at desc, u.id limit 1) x
                  where v.user_id = $1 and v.removed_at is null and v.is_default is distinct from (v.id = x.id)`, [userId]);
}
/* La ciudad de la persona (city_id en todo: regla 12). */
const CIUDAD_DE = (col: string) => `(select home_city_id from users where id = ${col})`;

/* Mis vehículos: TODOS los vivos (el tope de 10 es solo al agregar: una cuenta fusionada puede tener más; cambio 8), el predeterminado primero.
   Si al leer no hay exactamente uno predeterminado, se arregla con el candado de la persona y se vuelve a leer. */
export async function mios(userId: string): Promise<Vehiculo[]> {
  if (!esId(userId)) return [];
  const leer = async (c: Pick<PoolClient, "query">) =>
    (await c.query<Vehiculo>(`select ${COLS} from user_vehicles uv where uv.user_id = $1 and uv.removed_at is null order by uv.is_default desc, uv.created_at desc, uv.id`, [userId])).rows;
  const L = await leer(db());
  if (!L.length || L.filter((v) => v.def).length === 1) return L;
  return tx(async (c) => { await candado(c, userId); await unPredeterminado(c, userId); return leer(c); });
}
/* Uno de los míos (null = no existe o es de otra persona). */
export async function mio(userId: string, id: string): Promise<Vehiculo | null> {
  if (!esId(userId) || !esId(id)) return null;
  return (await db().query<Vehiculo>(`select ${COLS} from user_vehicles where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId])).rows[0] ?? null;
}

/* 24 dic · La visita que vuelve sin cargo lleva el mismo vehículo de la cita original, solo si sigue siendo de esta persona. Dentro de la transacción de quien la guarda. */
export async function mismoVehiculo(c: Pick<PoolClient, "query">, userId: string, de: string, a: string) {
  await c.query(`update operations o set vehicle_id = v.id from operations x join user_vehicles v on v.id = x.vehicle_id where o.id = $1::bigint and o.user_id = $3 and x.id = $2::bigint and v.user_id = $3 and v.removed_at is null`, [a, de, userId]);
}

/* Agregar: queda como predeterminado. Con millaje, su primera lectura del odómetro. */
export async function agregar(userId: string, p: VehiculoIn): Promise<ResVeh> {
  const V = validarVehiculo(p);
  if (!V.ok) return V;
  const otro = vinDeOtroAnio(V.v);
  if (otro) return otro;
  const v = V.v;
  return tx(async (c) => {
    await candado(c, userId);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from user_vehicles where user_id = $1 and removed_at is null`, [userId])).rows[0]!.n;
    if (n >= MAX_VEHICULOS) return { ok: false as const, msg: { es: "Tienes 10 vehículos. Quita uno para agregar otro.", en: "You have 10 vehicles. Remove one to add another." } };
    await c.query(`update user_vehicles set is_default = false, updated_at = now() where user_id = $1 and is_default`, [userId]);
    const r = await c.query<{ id: string }>(`insert into user_vehicles (user_id, year, make, model, mileage, veh_type, size, tire_size, plate, vin, is_default) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true) returning id::text`,
      [userId, v.year, v.make, v.model, v.mi, v.vt, v.size, v.tire, v.placa, v.vin]);
    const id = r.rows[0]!.id;
    if (v.mi != null) await c.query(`insert into vehicle_odometer (user_id, vehicle_id, city_id, miles, source) values ($1, $2::uuid, ${CIUDAD_DE("$1")}, $3, 'user')`, [userId, id, v.mi]);
    return { ok: true as const, id };
  });
}

/* Editar: valida igual que crear (validarVehiculo). El millaje de aquí es el que la persona escribe (puede corregirlo hacia abajo); si cambia, queda
   su lectura en el odómetro. No cambia cuál es el predeterminado. */
export async function editar(userId: string, id: string, p: VehiculoIn): Promise<ResVeh> {
  if (!esId(id)) return NO_EXISTE;
  const V = validarVehiculo(p);
  if (!V.ok) return V;
  const v = V.v;
  return tx(async (c) => {
    await candado(c, userId);
    const a = (await c.query<{ mi: number | null; year: number; vin: string | null }>(`select mileage as mi, year, vin from user_vehicles where id = $1::uuid and user_id = $2 and removed_at is null for update`, [id, userId])).rows[0];
    if (!a) return NO_EXISTE;
    const otro = vinDeOtroAnio(v, a);
    if (otro) return otro;
    await c.query(`update user_vehicles set year = $3, make = $4, model = $5, mileage = $6, veh_type = $7, size = $8, tire_size = $9, plate = $10, vin = $11, updated_at = now()
                    where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId, v.year, v.make, v.model, v.mi, v.vt, v.size, v.tire, v.placa, v.vin]);
    if (v.mi != null && v.mi !== a.mi) {
      // Revisión de D (hallazgo 0) · La corrección del dueño manda: las lecturas MAYORES que la que escribe (un dedazo suyo o del taller: 850000 por 85000)
      // se retiran (removed_at; nada se borra) antes de anotar la suya. Si no, recalcularProximo seguiría tomando la más alta y avisaría en cada ciclo.
      await c.query(`update vehicle_odometer set removed_at = now() where vehicle_id = $1::uuid and user_id = $2 and removed_at is null and miles > $3`, [id, userId, v.mi]);
      await c.query(`insert into vehicle_odometer (user_id, vehicle_id, city_id, miles, source) values ($1, $2::uuid, ${CIUDAD_DE("$1")}, $3, 'user')`, [userId, id, v.mi]);
      await recalcularProximo(c, userId, id);
    }
    return { ok: true as const, id };
  });
}
const NO_EXISTE = { ok: false as const, msg: { es: "Ese vehículo ya no está.", en: "That vehicle is gone." } };

/* Quitar: no borra (removed_at). En la MISMA transacción se apagan sus recordatorios (cambio 9) y, si era el predeterminado, otro pasa a serlo. */
export async function quitar(userId: string, id: string): Promise<boolean> {
  if (!esId(userId) || !esId(id)) return false;
  return tx(async (c) => {
    await candado(c, userId);
    const r = await c.query(`update user_vehicles set removed_at = now(), is_default = false, updated_at = now() where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId]);
    if (!r.rowCount) return false;
    await c.query(`update vehicle_reminders set status = 'apagado', updated_at = now() where vehicle_id = $1::uuid and user_id = $2 and status = 'activo'`, [id, userId]);
    await unPredeterminado(c, userId);
    return true;
  });
}

/* Elegir el predeterminado (el que usa la cita). */
export async function elegir(userId: string, id: string): Promise<boolean> {
  if (!esId(userId) || !esId(id)) return false;
  return tx(async (c) => {
    await candado(c, userId);
    const ok = (await c.query(`select 1 from user_vehicles where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId])).rowCount;
    if (!ok) return false;
    await c.query(`update user_vehicles set is_default = (id = $2::uuid), updated_at = now() where user_id = $1 and removed_at is null`, [userId, id]);
    return true;
  });
}

/* El millaje (cambio 5). Dos caminos, una sola función:
   · la persona ({ userId, vehiculo }): solo en un vehículo suyo y vivo;
   · el taller ({ negocio, opNum }, desde citaPaso «recibido» con SU transacción): el vehículo sale de operations.vehicle_id de la cita CONFIRMADA de ese
     negocio, y la lectura entra solo si ese vehículo es de la persona de la cita. Una cita sin vehículo (antigua) no hace nada aquí: el millaje
     queda solo en la cita. No devuelve nada del vehículo ni dice si la lectura fue menor que la anterior.
   El millaje del vehículo solo sube: una lectura menor queda en el odómetro y no lo pisa (regla 7). Una lectura por cita y fuente (índice único). */
export type QuienMillaje = { userId: string; vehiculo: string } | { negocio: string; opNum: string };
export async function registrarMillaje(c: PoolClient | null, quien: QuienMillaje, miles: number, source: "user" | "taller" | "cita"): Promise<boolean> {
  const mi = Math.round(Number(miles));
  if (!(Number.isFinite(mi) && mi >= 0 && mi <= MILLAS_MAX)) return false;
  const hacer = async (k: PoolClient): Promise<boolean> => {
    if ("userId" in quien) {
      if (!esId(quien.userId) || !esId(quien.vehiculo) || source !== "user") return false;
      await candado(k, quien.userId);
      const r = await k.query<{ v: string }>(`insert into vehicle_odometer (user_id, vehicle_id, city_id, miles, source)
          select v.user_id, v.id, ${CIUDAD_DE("v.user_id")}, $3, 'user' from user_vehicles v where v.id = $1::uuid and v.user_id = $2 and v.removed_at is null returning vehicle_id::text as v`,
        [quien.vehiculo, quien.userId, mi]);
      if (!r.rowCount) return false;
      await k.query(`update user_vehicles set mileage = $3, updated_at = now() where id = $1::uuid and user_id = $2 and removed_at is null and (mileage is null or mileage < $3)`, [quien.vehiculo, quien.userId, mi]);
      await recalcularProximo(k, quien.userId, quien.vehiculo);
      return true;
    }
    if (source === "user") return false;
    // El candado de la persona de la cita ANTES de tocar su odómetro, su vehículo o sus recordatorios (el mismo orden que sus propios caminos).
    const duena = (await k.query<{ u: string | null }>(`select o.user_id::text as u from operations o where o.business_id = $1 and o.number = $2 and o.kind = 'appointment'`, [quien.negocio, quien.opNum])).rows[0]?.u;
    if (!duena) return true;
    await candado(k, duena);
    const r = await k.query<{ u: string; v: string }>(`insert into vehicle_odometer (user_id, vehicle_id, city_id, miles, source, operation_id)
        select v.user_id, v.id, o.city_id, $3, $4, o.id from operations o join user_vehicles v on v.id = o.vehicle_id and v.user_id = o.user_id and v.removed_at is null
         where o.business_id = $1 and o.number = $2 and o.kind = 'appointment' and o.status = 'confirmed'
        on conflict (operation_id, source) where operation_id is not null do nothing returning user_id::text as u, vehicle_id::text as v`, [quien.negocio, quien.opNum, mi, source]);
    const x = r.rows[0];
    if (x) {
      await k.query(`update user_vehicles set mileage = $3, updated_at = now() where id = $1::uuid and user_id = $2 and removed_at is null and (mileage is null or mileage < $3)`, [x.v, x.u, mi]);
      await recalcularProximo(k, x.u, x.v);
    }
    return true;
  };
  return c ? hacer(c) : tx(hacer);
}

/* next_check_on (cambio 19): lo que llegue primero entre due_on y el día estimado en que se alcanzan las due_miles. El ritmo sale de la lectura más
   alta (la última si empatan) y la más reciente con al menos 7 días antes y no mayor; acotado a 0-150 mi/día (RITMO: 7 días, 150 mi/día). Una lectura menor no cuenta. Sin
   ritmo, solo por tiempo (y «ya llegó» si la lectura más alta ya pasó las millas). Lo recalculan una lectura nueva y el reinicio del ciclo.
   D-4 · Nunca antes del aplazamiento (snooze_until), y el que ya avisó en este ciclo y aplazamiento no vuelve al índice del barrido (el barrido lo
   deja en null al reclamarlo: el índice solo guarda lo pendiente). */
export async function recalcularProximo(c: PoolClient, userId: string, vehiculo: string) {
  await c.query(
    `with l as (select miles, at from vehicle_odometer where vehicle_id = $1::uuid and user_id = $2 and removed_at is null order by miles desc, at desc limit 1),
          p as (select o.miles, o.at from vehicle_odometer o, l where o.vehicle_id = $1::uuid and o.user_id = $2 and o.removed_at is null
                   and o.at <= l.at - make_interval(days => 7) and o.miles <= l.miles order by o.at desc limit 1),
          r as (select l.miles as lm, l.at as la,
                       case when p.miles is not null then least(150::float8, greatest(0::float8, (l.miles - p.miles) / greatest(1::float8, extract(epoch from l.at - p.at) / 86400))) end as ritmo
                  from (select 1) uno left join l on true left join p on true)
     update vehicle_reminders x set next_check_on = greatest(least(x.due_on,
              case when x.due_miles is null or r.lm is null then null when x.due_miles <= r.lm then (now() at time zone zona_persona($2::uuid))::date
                   when r.ritmo > 0 then (r.la::date + ceil((x.due_miles - r.lm) / r.ritmo)::int) end), x.snooze_until), updated_at = now()
       from r where x.vehicle_id = $1::uuid and x.user_id = $2 and x.status = 'activo' and x.removed_at is null
        and (x.notified_cycle is distinct from x.cycle or x.notified_snooze is distinct from x.snooze_until)`, [vehiculo, userId]);
}

/* El relleno de operations.vehicle_id de las citas de antes (cambios 7 y 14): una tarea del barrido central, por tandas con cursor por id, SIN tocar
   updated_at (los plazos y negociosConRetenido cuentan desde él), y se apaga sola al terminar (relleno_progreso.hecho_at). Solo citas; el id de
   details.veh solo si tiene forma de uuid (un valor viejo no aborta la tanda: el case decide antes del cast) y solo si ese vehículo es de la misma
   persona; las nacidas de una solicitud, desde service_requests.vehicle_id con la misma condición. Las cuentas ya purgadas se saltan. */
export const RELLENO_TANDA = 1000;
export async function rellenarVehiculoCitas(tanda = RELLENO_TANDA): Promise<number> {
  const p = (await db().query<{ desde: string; hecho: boolean }>(`select desde::text, hecho_at is not null as hecho from relleno_progreso where tarea = 'operations_vehicle_id'`)).rows[0];
  if (!p || p.hecho) return 0;
  return tx(async (c) => {
    await c.query(`set local lock_timeout = '2s'`);
    const ids = (await c.query<{ id: string }>(`select o.id::text from operations o where o.id > $1::bigint and o.kind = 'appointment' order by o.id limit $2::int`, [p.desde, tanda])).rows.map((x) => x.id);
    if (!ids.length) { await c.query(`update relleno_progreso set hecho_at = now(), updated_at = now() where tarea = 'operations_vehicle_id'`); return 0; }
    const a = await c.query(`update operations o set vehicle_id = v.id from user_vehicles v, users u
       where o.id = any($1::bigint[]) and o.kind = 'appointment' and o.vehicle_id is null and o.details ? 'veh'
         and v.id = case when o.details->'veh'->>'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (o.details->'veh'->>'id')::uuid end
         and v.user_id = o.user_id and u.id = o.user_id and u.purged_at is null`, [ids]);
    const b = await c.query(`update operations o set vehicle_id = r.vehicle_id from service_requests r, user_vehicles v, users u
       where o.id = any($1::bigint[]) and o.kind = 'appointment' and o.vehicle_id is null and r.operation_id = o.id and r.user_id = o.user_id
         and v.id = r.vehicle_id and v.user_id = o.user_id and u.id = o.user_id and u.purged_at is null`, [ids]);
    await c.query(`update relleno_progreso set desde = $1::bigint, updated_at = now() where tarea = 'operations_vehicle_id'`, [ids[ids.length - 1]]);
    return (a.rowCount ?? 0) + (b.rowCount ?? 0);
  });
}

/* ── D-2 · Mis vehículos y el historial por vehículo (plan auto-d.md, puntos 1 y 2; reglas 1-5; cambios 8, 12) ──────────────────────────────
   Comparado (regla 4): Carfax Car Care (garaje, retiros por modelo y año, «lo hice yo») y Openbay / YourMechanic (historial que se llena solo con
   cada servicio, con su recibo). Todo sale con el user_id de la sesión: el vehículo de otra persona «no existe» (null). Paginado por cursor. */
export type CitaVeh = { numero: string; negocio: string; svc: Bi; ymd: string; st: "ok" | "done"; paso: string | null; total: number; desde: boolean; hasta: number | null; millas: number | null;
  garantia: { m: number; mi: number | null; hasta: string; vigente: boolean } | null; aprobado: { t: Bi; tot: number }[]; pendiente: { id: string; t: Bi; urg: "now" | "soon" | "later" }[] };
export type ServicioPropio = { id: string; ymd: string; millas: number | null; que: string; nota: string | null };
export type SolVeh = { numero: string; mode: string; que: Bi; ymd: string };
export type Pagina<T> = { filas: T[]; sigue: string | null };
export const HIST_POR_PAGINA = 10;
export const SERV_POR_PAGINA = 10;
export const MAX_SERVICIOS = 300;
const CUR_HIST = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)\|(\d{1,18})$/;
const CUR_SERV = /^(\d{4}-\d{2}-\d{2})\|([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/* Las citas de ESE vehículo y de ESA persona (operations.vehicle_id, índice operations_vehiculo_idx), lo más nuevo primero, por cursor (scheduled_at,
   id: operations no tiene created_at). Confirmadas y entregadas (no las que no llegaron). Millaje de entrada: la lectura del taller de esa cita, o el
   que la persona dio al reservar. Garantía: la del taller (trade_settings) desde el día de la entrega. Del estimado vigente y sus extras: lo aprobado
   y lo rechazado («Recomendado pendiente», con su título copiado de la línea). El relleno de vehicle_id puede no haber acabado (cambio 14). */
export async function historial(userId: string, vehiculo: string, cursor: string | null = null): Promise<Pagina<CitaVeh> | null> {
  if (!(await mio(userId, vehiculo))) return null;
  const m = CUR_HIST.exec(String(cursor ?? ""));
  const L = (await db().query<CitaVeh & { k: string; iso: string }>(
    `select o.id::text as k, o.number as numero, b.name as negocio, coalesce(o.details->'svc', jsonb_build_object('es', '', 'en', '')) as svc,
            (o.scheduled_at at time zone c.timezone)::date::text as ymd, case when o.status = 'done' then 'done' else 'ok' end as st, o.status_detail as paso, coalesce(${CITA_APROBADO("o")}, case when o.status = 'done' or ${CITA_DESDE("o")} then o.total_cents else (select t.total from cita_total_final(o.id) t) end, 0) as total, ${CITA_DESDE("o")} as desde, ${CITA_HASTA("o")} as hasta,
            coalesce((select x.miles from vehicle_odometer x where x.operation_id = o.id and x.user_id = $1 and x.vehicle_id = $2::uuid and x.removed_at is null order by (x.source = 'taller') desc, x.id limit 1),
                     case when o.details->'veh'->>'mi' ~ '^[0-9]{1,7}$' then (o.details->'veh'->>'mi')::int end) as millas,
            case when o.status = 'done' and o.done_at is not null and coalesce(t.warranty_months, 0) > 0 then jsonb_build_object('m', t.warranty_months, 'mi', t.warranty_miles,
                   'desde', (o.done_at at time zone c.timezone)::date::text, 'hoy', (now() at time zone c.timezone)::date::text) end as garantia,
            coalesce(l.ap, '[]'::jsonb) as aprobado, coalesce(l.no, '[]'::jsonb) as pendiente,
            to_char(o.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as iso
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id left join trade_settings t on t.business_id = o.business_id
       left join lateral (select jsonb_agg(jsonb_build_object('t', x.title, 'tot', coalesce(x.final_cents, x.line_total_cents)) order by x.sort, x.id) filter (where x.decision = 'ok') as ap,
                                 jsonb_agg(jsonb_build_object('id', x.id::text, 't', x.title, 'urg', x.urgency) order by x.sort, x.id) filter (where x.decision = 'no') as no
                            from estimate_lines x
                           where x.operation_id = o.id and (x.is_extra or x.estimate_id = (select e.id from estimates e where e.operation_id = o.id and e.status <> 'superseded' order by e.version desc limit 1))) l on true
      where o.vehicle_id = $2::uuid and o.user_id = $1 and o.kind = 'appointment' and o.status in ('confirmed', 'done') and coalesce(o.status_detail, '') <> 'noshow'
        and ($3::timestamptz is null or (o.scheduled_at, o.id) < ($3::timestamptz, $4::bigint))
      order by o.scheduled_at desc, o.id desc limit ${HIST_POR_PAGINA + 1}`, [userId, vehiculo, m ? m[1] : null, m ? m[2] : null])).rows;
  const filas = L.slice(0, HIST_POR_PAGINA), u = filas[filas.length - 1];
  return { filas: filas.map(({ k: _k, iso: _i, garantia: g, ...x }) => ({ ...x, garantia: g ? vigencia(g as unknown as GarantiaDb) : null })), sigue: L.length > HIST_POR_PAGINA && u ? `${u.iso}|${u.k}` : null };
}
/* «Vigente hasta»: el día de la entrega más los meses de garantía del taller (una sola suma, no encadenada); si ese mes no tiene el día, el último del
   mes (31 ene + 1 mes = 28 o 29 feb). Las fechas son las de la ciudad de la cita. */
type GarantiaDb = { m: number; mi: number | null; desde: string; hoy: string };
function vigencia(g: GarantiaDb): NonNullable<CitaVeh["garantia"]> {
  const [y, mo, d] = g.desde.split("-").map(Number) as [number, number, number];
  const t = (mo - 1) + g.m, ay = y + Math.floor(t / 12), am = t % 12, ult = new Date(Date.UTC(ay, am + 1, 0)).getUTCDate();
  const hasta = `${ay}-${String(am + 1).padStart(2, "0")}-${String(Math.min(d, ult)).padStart(2, "0")}`;
  return { m: g.m, mi: g.mi, hasta, vigente: hasta >= g.hoy };
}

/* Lo que pidió para ese vehículo (pre-estimados, cotizaciones, piezas, urgencias): las 10 más nuevas; la lista entera está en Mis cotizaciones. */
export async function solicitudesDe(userId: string, vehiculo: string): Promise<SolVeh[] | null> {
  if (!(await mio(userId, vehiculo))) return null;
  return (await db().query<SolVeh>(
    `select r.number as numero, r.mode, case when r.mode = 'pz' and nullif(r.form->>'pieza', '') is not null then jsonb_build_object('es', r.form->>'pieza', 'en', r.form->>'pieza')
            else coalesce(r.form->'svc', jsonb_build_object('es', '', 'en', '')) end as que, (r.created_at at time zone ci.timezone)::date::text as ymd
       from service_requests r join cities ci on ci.id = r.city_id
      where r.user_id = $1 and r.vehicle_id = $2::uuid order by r.created_at desc, r.id desc limit 10`, [userId, vehiculo])).rows;
}

/* «Lo hice yo» (servicio propio): fecha, millaje, qué y nota. Texto limpio (sin caracteres de control ni invisibles) y con tope. */
const limpiarTxt = (s: unknown, max: number) => String(s ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export type ServicioIn = { fecha: string; millas?: number | null; que: string; nota?: string | null };
export function validarServicio(p: ServicioIn): { ok: true; v: { fecha: string; mi: number | null; que: string; nota: string | null } } | { ok: false; msg: Bi } {
  const fecha = String(p?.fecha ?? ""), t = Date.parse(`${fecha}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== fecha || fecha < "1950-01-01" || t > Date.now() + 864e5)
    return { ok: false, msg: { es: "Elige la fecha (hoy o antes).", en: "Pick the date (today or before)." } };
  const mi = p?.millas == null || p.millas === ("" as never) ? null : Math.round(Number(p.millas));
  if (mi != null && !(mi >= 0 && mi <= MILLAS_MAX)) return { ok: false, msg: { es: "Revisa el millaje.", en: "Check the mileage." } };
  const que = limpiarTxt(p?.que, 80), nota = limpiarTxt(p?.nota, 300) || null;
  if (que.length < 2) return { ok: false, msg: { es: "Escribe qué le hiciste.", en: "Type what you did." } };
  return { ok: true, v: { fecha, mi, que, nota } };
}
export async function agregarServicio(userId: string, vehiculo: string, p: ServicioIn): Promise<ResVeh> {
  if (!esId(userId) || !esId(vehiculo)) return NO_EXISTE;
  const V = validarServicio(p);
  if (!V.ok) return V;
  const v = V.v;
  return tx(async (c) => {
    await candado(c, userId);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from vehicle_services where user_id = $1 and vehicle_id = $2::uuid and removed_at is null`, [userId, vehiculo])).rows[0]!.n;
    if (n >= MAX_SERVICIOS) return { ok: false as const, msg: { es: "Este vehículo ya tiene 300 servicios anotados. Quita alguno para anotar otro.", en: "This vehicle already has 300 logged services. Remove one to log another." } };
    const r = await c.query<{ id: string }>(`insert into vehicle_services (user_id, vehicle_id, city_id, done_on, miles, what, note)
        select v.user_id, v.id, ${CIUDAD_DE("v.user_id")}, $3::date, $4, jsonb_build_object('es', $5::text, 'en', $5::text), $6 from user_vehicles v where v.id = $1::uuid and v.user_id = $2 and v.removed_at is null returning id::text`,
      [vehiculo, userId, v.fecha, v.mi, v.que, v.nota]);
    return r.rows[0] ? { ok: true as const, id: r.rows[0].id } : NO_EXISTE;
  });
}
export async function quitarServicio(userId: string, id: string): Promise<boolean> {
  if (!esId(userId) || !esId(id)) return false;
  return ((await db().query(`update vehicle_services set removed_at = now() where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId])).rowCount ?? 0) > 0;
}
export async function servicios(userId: string, vehiculo: string, cursor: string | null = null): Promise<Pagina<ServicioPropio> | null> {
  if (!(await mio(userId, vehiculo))) return null;
  const m = CUR_SERV.exec(String(cursor ?? ""));
  const L = (await db().query<ServicioPropio>(
    `select s.id::text, s.done_on::text as ymd, s.miles as millas, s.what->>'es' as que, s.note as nota from vehicle_services s
      where s.vehicle_id = $2::uuid and s.user_id = $1 and s.removed_at is null and ($3::date is null or (s.done_on, s.id) < ($3::date, $4::uuid))
      order by s.done_on desc, s.id desc limit ${SERV_POR_PAGINA + 1}`, [userId, vehiculo, m ? m[1] : null, m ? m[2] : null])).rows;
  const filas = L.slice(0, SERV_POR_PAGINA), u = filas[filas.length - 1];
  return { filas, sigue: L.length > SERV_POR_PAGINA && u ? `${u.ymd}|${u.id}` : null };
}

/* ── D-4 · Super Admin › Usuarios 360°: sus vehículos (plan auto-d.md punto 6, regla 13, cambio 10) ─────────────────────────────────────────
   Solo después de usuario360() (permiso usr:ver, el que ya ve el teléfono y el correo de la persona, y su ciudad). Placa y VIN: los últimos 4,
   y nunca en solo lectura (soloLectura(): la vista «ver como» del panel); fuera de eso, ni los últimos 4. Incluye los quitados (con su fecha). */
export type Vehiculo360 = { id: string; year: number; make: string; model: string; mileage: number | null; size: string; def: boolean; placa4: string | null; vin4: string | null; quitado: string | null };
export async function vehiculos360(userId: string, verPlaca: boolean): Promise<Vehiculo360[]> {
  if (!esId(userId)) return [];
  return (await db().query<Vehiculo360>(
    `select id::text, year, make, model, mileage, size, is_default as def, case when $2::boolean then right(plate, 4) end as placa4, case when $2::boolean then right(vin, 4) end as vin4,
            removed_at::text as quitado
       from user_vehicles where user_id = $1 order by user_vehicles.removed_at is not null, user_vehicles.is_default desc, user_vehicles.created_at desc, user_vehicles.id limit 30`, [userId, verPlaca])).rows;
}
/* «Ver como» (Super Admin, lib/datos vistaPrevia) nunca lleva la placa ni el VIN (cambio 10): ni los de Mis vehículos ni la copia de la cita. */
const PLACA_VIN = new Set(["plate", "vin", "customer_plate", "customer_vin"]);
export function sinPlacaNiVin<T extends Record<string, unknown>>(f: T): T {
  return Object.fromEntries(Object.entries(f).map(([k, x]) => [k, PLACA_VIN.has(k) && x != null ? "••••" : x])) as T;
}
