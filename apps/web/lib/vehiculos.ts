import "server-only";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { MARCAS } from "./catalogo-sub-comun";
import { limpiarVin, vinValido } from "./autos-comun";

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
  const tire = p?.tire && /^[0-9]{3}\/[0-9]{2}R[0-9]{2}$/.test(String(p.tire)) ? String(p.tire) : null;
  // B3 · Placa y VIN opcionales, validados aquí (la base repite los dos límites: 0487). Vacíos = no se guardan.
  const placa = String(p?.placa ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "") || null, vin = limpiarVin(String(p?.vin ?? "")) || null;
  if (placa && !(placa.length >= 2 && placa.length <= 10)) return { ok: false, msg: { es: "Revisa la placa (de 2 a 10 letras y números).", en: "Check the plate (2 to 10 letters and numbers)." } };
  if (vin && !vinValido(vin)) return { ok: false, msg: { es: "Ese VIN no es válido. Revisa los 17 caracteres.", en: "That VIN is not valid. Check the 17 characters." } };
  return { ok: true, v: { year, make, model, mi, size, vt: size === "v" ? "s" : size, tire, placa, vin } };
}

const candado = (c: PoolClient, userId: string) => c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`veh:${userId}`]);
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

/* Agregar: queda como predeterminado. Con millaje, su primera lectura del odómetro. */
export async function agregar(userId: string, p: VehiculoIn): Promise<ResVeh> {
  const V = validarVehiculo(p);
  if (!V.ok) return V;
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
    const a = (await c.query<{ mi: number | null }>(`select mileage as mi from user_vehicles where id = $1::uuid and user_id = $2 and removed_at is null for update`, [id, userId])).rows[0];
    if (!a) return NO_EXISTE;
    await c.query(`update user_vehicles set year = $3, make = $4, model = $5, mileage = $6, veh_type = $7, size = $8, tire_size = $9, plate = $10, vin = $11, updated_at = now()
                    where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId, v.year, v.make, v.model, v.mi, v.vt, v.size, v.tire, v.placa, v.vin]);
    if (v.mi != null && v.mi !== a.mi) {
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
      const r = await k.query<{ v: string }>(`insert into vehicle_odometer (user_id, vehicle_id, city_id, miles, source)
          select v.user_id, v.id, ${CIUDAD_DE("v.user_id")}, $3, 'user' from user_vehicles v where v.id = $1::uuid and v.user_id = $2 and v.removed_at is null returning vehicle_id::text as v`,
        [quien.vehiculo, quien.userId, mi]);
      if (!r.rowCount) return false;
      await k.query(`update user_vehicles set mileage = $3, updated_at = now() where id = $1::uuid and user_id = $2 and removed_at is null and (mileage is null or mileage < $3)`, [quien.vehiculo, quien.userId, mi]);
      await recalcularProximo(k, quien.userId, quien.vehiculo);
      return true;
    }
    if (source === "user") return false;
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
   ritmo, solo por tiempo (y «ya llegó» si la lectura más alta ya pasó las millas). Lo recalculan una lectura nueva y el reinicio del ciclo. */
export async function recalcularProximo(c: PoolClient, userId: string, vehiculo: string) {
  await c.query(
    `with l as (select miles, at from vehicle_odometer where vehicle_id = $1::uuid and user_id = $2 and removed_at is null order by miles desc, at desc limit 1),
          p as (select o.miles, o.at from vehicle_odometer o, l where o.vehicle_id = $1::uuid and o.user_id = $2 and o.removed_at is null
                   and o.at <= l.at - make_interval(days => 7) and o.miles <= l.miles order by o.at desc limit 1),
          r as (select l.miles as lm, l.at as la,
                       case when p.miles is not null then least(150::float8, greatest(0::float8, (l.miles - p.miles) / greatest(1::float8, extract(epoch from l.at - p.at) / 86400))) end as ritmo
                  from (select 1) uno left join l on true left join p on true)
     update vehicle_reminders x set next_check_on = least(x.due_on,
              case when x.due_miles is null or r.lm is null then null when x.due_miles <= r.lm then (now() at time zone 'America/New_York')::date
                   when r.ritmo > 0 then (r.la::date + ceil((x.due_miles - r.lm) / r.ritmo)::int) end), updated_at = now()
       from r where x.vehicle_id = $1::uuid and x.user_id = $2 and x.status = 'activo' and x.removed_at is null`, [vehiculo, userId]);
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
