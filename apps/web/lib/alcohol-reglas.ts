import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { CLASES_ALCOHOL, esClaseAlcohol, esTipoLicenciaAlcohol, esZonaAlcohol, horasValidas, tramoValido, type ClaseAlcohol, type HorasSemana, type MotivoDireccion, type Tramo } from "./alcohol-comun";

/* 9al-1 (decisión BQ; plan docs/diseno/plan/alcohol.md §3.2 y §4.5) · Las REGLAS del alcohol por tipo de licencia (horas, límites por clase, qué se
   entrega, transportista, RAMP, solo tarjeta, un pedido vivo) y las DIRECCIONES donde no se entrega. Todo vive en la base (0439) y aquí se lee o se
   escribe con su auditoría:
   · alcohol_rules es versionada y de SOLO INSERCIÓN: cambiar una regla es poner una versión nueva con motivo (3 a 200); un pedido que ya se pagó guarda
     la suya (0442, no retroactivo). Los valores de fábrica NO están confirmados por el abogado (verificado_por_abogado = false) y se dicen así.
   · alcohol_en_horas, alcohol_limite_ml y alcohol_direccion_prohibida son de la base: aquí no se recalcula nada, se pregunta (el servidor decide).
   · Las zonas no se editan ni se borran: se ponen y se retiran (con quién, cuándo y motivo).
   Quien llama (la acción del Super Admin) ya revisó la sesión, el permiso y los dos pasos; la base vuelve a exigir una persona del equipo activa. */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
export type Res<T = unknown> = ({ ok: true } & T) | { ok: false; msg: Bi };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/, ZIP = /^\d{5}$/;
const motivoOk = (m: unknown) => (typeof m === "string" && m.trim().length >= 3 && m.trim().length <= 200 ? m.trim() : null);
const mlOk = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 60000;
async function auditar(c: Q, staff: string, action: string, targetKind: string, targetId: string, ciudad: string | null, before: unknown, after: unknown, reason: string) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
    [staff, action, targetKind, targetId, ciudad, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after), reason]);
}

/* Antes de escribir (la base lo vuelve a exigir en su disparador: si cambia entre medio, lanza y quien llama deshace). */
// Persona del equipo activa y de esa ciudad (ciudad null = todo el estado: solo el equipo de todas las ciudades). La base lo vuelve a exigir.
const esEquipoDe = async (c: Q, staff: string, ciudad: string | null) => !!(await c.query(
  `select 1 from staff_members where user_id = $1::uuid and status = 'active' and (cardinality(cities) = 0 or ($2::text is not null and $2::text = any(cities)))`, [staff, ciudad])).rowCount;
/* Un polígono GeoJSON (Polygon o MultiPolygon, válido) antes de escribir. Con su propio punto de guardado: un GeoJSON roto hace fallar la consulta y
   sin él la transacción de quien llama quedaría abortada. */
async function poligonoValido(c: PoolClient, geo: string): Promise<boolean> {
  await c.query("savepoint alc_poligono");
  try {
    const ok = !!(await c.query<{ ok: boolean }>(`select st_geometrytype(g) in ('ST_Polygon', 'ST_MultiPolygon') and st_isvalid(g) as ok from (select st_geomfromgeojson($1::text) as g) x`, [geo])).rows[0]?.ok;
    await c.query("release savepoint alc_poligono");
    return ok;
  } catch {
    await c.query("rollback to savepoint alc_poligono");
    return false;
  }
}

/* ── La regla ── */
export type ReglaAlcohol = {
  id: string; estado: string; tipo: string; horas: HorasSemana; horasDomingo: Tramo; ml: Record<ClaseAlcohol, number>; entrega: ClaseAlcohol[];
  transportista: boolean; ramp: boolean; soloTarjeta: boolean; unPedidoActivo: boolean; abogado: boolean; fabrica: boolean; motivo: string; desde: string;
};
const SELECT_REGLA = `select id::text, state as estado, type_key as tipo, hours as horas, hours_domingo as "horasDomingo",
                             jsonb_build_object('cerveza', cerveza_ml_max, 'vino', vino_ml_max, 'rtd', rtd_ml_max, 'licor', licor_ml_max) as ml,
                             entrega_clases as entrega, exige_transportista as transportista, exige_ramp as ramp, solo_tarjeta as "soloTarjeta",
                             un_pedido_activo as "unPedidoActivo", verificado_por_abogado as abogado, fabrica, reason as motivo, created_at as desde`;
/* La que rige para un estado y tipo de licencia (la última versión), o null si no hay ninguna (entonces nada se vende: lo más estricto). */
export async function reglaAlcohol(c: Q, estado: string, tipo: string): Promise<ReglaAlcohol | null> {
  if (estado !== "PA" || !esTipoLicenciaAlcohol(tipo)) return null;
  return (await c.query<ReglaAlcohol>(`${SELECT_REGLA} from alcohol_regla($1, $2) where id is not null`, [estado, tipo])).rows[0] ?? null;
}
/* Las vigentes de todos los tipos activos (Super Admin › Catálogo › Alcohol › Reglas): una consulta, sin N+1. */
export async function reglasAlcoholVigentes(c: Q): Promise<ReglaAlcohol[]> {
  return (await c.query<ReglaAlcohol>(
    `${SELECT_REGLA} from (select distinct on (r.state, r.type_key) r.* from alcohol_rules r join alcohol_license_types t on t.key = r.type_key and t.status = 'active'
                            order by r.state, r.type_key, r.id desc) x order by tipo`)).rows;
}
/* Las versiones de un tipo (más nueva primero), por cursor. */
export async function versionesReglaAlcohol(c: Q, tipo: string, o: { antes?: string | null; limite?: number } = {}): Promise<ReglaAlcohol[]> {
  if (!esTipoLicenciaAlcohol(tipo) || (o.antes != null && !ID.test(o.antes))) return [];
  return (await c.query<ReglaAlcohol>(`${SELECT_REGLA} from alcohol_rules r where r.state = 'PA' and r.type_key = $1 and ($2::bigint is null or r.id < $2::bigint) order by r.id desc limit $3`,
    [tipo, o.antes ?? null, Math.min(Math.max(o.limite ?? 20, 1), 50)])).rows;
}

/* El máximo de una clase para una licencia (vino y cocteles listos, 0 sin su permiso). De la base. */
export async function limiteMl(c: Q, regla: string, clase: ClaseAlcohol, permisos: { vino: boolean; rtd: boolean }): Promise<number> {
  if (!ID.test(regla) || !esClaseAlcohol(clase)) return 0;
  return (await c.query<{ n: number }>(`select alcohol_limite_ml($1::bigint, $2, $3, $4) as n`, [regla, clase, !!permisos.vino, !!permisos.rtd])).rows[0]?.n ?? 0;
}
/* ¿Ese momento cae dentro de las horas de la regla, en la zona de la ciudad? De la base (el cambio de horario lo resuelve «at time zone»). */
export async function enHoras(c: Q, regla: string, domingo: boolean, en: Date, ciudad: string): Promise<boolean> {
  if (!ID.test(regla)) return false;
  return !!(await c.query<{ ok: boolean }>(
    `select alcohol_en_horas($1::bigint, $2, $3::timestamptz, (select timezone from cities where id = $4)) as ok`, [regla, !!domingo, en.toISOString(), ciudad])).rows[0]?.ok;
}

/* ── Una versión nueva ── la pone una persona del equipo con motivo; «abogado» marca que la confirmó el abogado (se dice en la pantalla). */
export type NuevaRegla = {
  staff: string; tipo: string; horas: unknown; horasDomingo: unknown; ml: Partial<Record<ClaseAlcohol, unknown>>; entrega: unknown;
  transportista: boolean; ramp: boolean; soloTarjeta: boolean; unPedidoActivo: boolean; abogado: boolean; motivo: string;
};
export async function nuevaVersionRegla(c: PoolClient, x: NuevaRegla): Promise<Res<{ id: string }>> {
  const m = motivoOk(x.motivo);
  if (!UUID.test(x.staff)) return no("No encontré tu cuenta.", "I couldn't find your account.");
  if (!esTipoLicenciaAlcohol(x.tipo)) return no("Ese tipo de licencia no existe.", "That license type does not exist.");
  if (!m) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  if (!horasValidas(x.horas)) return no("Revisa las horas: cada día abre antes de cerrar, o está cerrado.", "Check the hours: each day opens before it closes, or is closed.");
  if (x.horasDomingo !== null && !tramoValido(x.horasDomingo)) return no("Revisa las horas del domingo con permiso.", "Check the Sunday permit hours.");
  if (!CLASES_ALCOHOL.every((k) => mlOk(x.ml?.[k]))) return no("Revisa los máximos: de 0 a 60 000 ml por clase.", "Check the limits: 0 to 60,000 ml per class.");
  const entrega = Array.isArray(x.entrega) ? [...new Set(x.entrega)] : null;
  if (!entrega || !entrega.every(esClaseAlcohol)) return no("Revisa qué clases se entregan.", "Check which classes are delivered.");
  for (const b of [x.transportista, x.ramp, x.soloTarjeta, x.unPedidoActivo, x.abogado]) if (typeof b !== "boolean") return no("Revisa las opciones de la regla.", "Check the rule options.");
  if (!(await esEquipoDe(c, x.staff, null))) return no("Las reglas las cambia el equipo de To'Latino de todas las ciudades.", "The To'Latino team for all cities changes the rules.");
  await ponerAcceso(c, { equipo: x.staff });
  const antes = await reglaAlcohol(c, "PA", x.tipo);
  const id = (await c.query<{ id: string }>(
      `insert into alcohol_rules (state, type_key, hours, hours_domingo, cerveza_ml_max, vino_ml_max, rtd_ml_max, licor_ml_max, entrega_clases,
                                  exige_transportista, exige_ramp, solo_tarjeta, un_pedido_activo, verificado_por_abogado, created_by, reason)
       values ('PA', $1, $2::jsonb, $3::jsonb, $4, $5, $6, $7, $8::text[], $9, $10, $11, $12, $13, $14::uuid, $15) returning id::text`,
      [x.tipo, JSON.stringify(x.horas), x.horasDomingo === null ? null : JSON.stringify(x.horasDomingo), x.ml.cerveza, x.ml.vino, x.ml.rtd, x.ml.licor, entrega,
       x.transportista, x.ramp, x.soloTarjeta, x.unPedidoActivo, x.abogado, x.staff, m])).rows[0]!.id;
  const resumen = (ml: Partial<Record<ClaseAlcohol, unknown>>, ent: unknown, abogado: boolean) =>
    ({ cerveza_ml: ml.cerveza, vino_ml: ml.vino, rtd_ml: ml.rtd, licor_ml: ml.licor, entrega: ent, abogado: abogado ? "confirmada por el abogado" : "sin confirmar" });
  await auditar(c, x.staff, "alcohol.regla_version", "alcohol_rule", id, null, antes ? resumen(antes.ml, antes.entrega, antes.abogado) : null, { tipo: x.tipo, ...resumen(x.ml, entrega, x.abogado) }, m);
  return { ok: true, id };
}

/* ── Direcciones donde no se entrega ── */
export type ZonaProhibida = { id: string; ciudad: string | null; tipo: string; nombre: string; zips: string[]; poligono: boolean; motivo: string; activa: boolean; desde: string };
/* Las zonas (activas primero), por cursor sobre el id. Sin la geometría: solo si tiene polígono. */
export async function zonasProhibidas(c: Q, o: { ciudad?: string | null; antes?: string | null; limite?: number } = {}): Promise<ZonaProhibida[]> {
  if (o.antes != null && !ID.test(o.antes)) return [];
  return (await c.query<ZonaProhibida>(
    `select id::text, city_id as ciudad, kind as tipo, name as nombre, zips, geom is not null as poligono, reason as motivo, status = 'active' as activa, created_at as desde
       from alcohol_zonas_sin_entrega z where ($1::text is null or z.city_id = $1 or z.city_id is null) and ($2::bigint is null or z.id < $2::bigint)
      order by z.id desc limit $3`, [o.ciudad ?? null, o.antes ?? null, Math.min(Math.max(o.limite ?? 30, 1), 100)])).rows;
}
/* Poner una zona: por códigos postales y/o un polígono GeoJSON (MultiPolygon o Polygon, coordenadas WGS84). La base revisa la forma. */
export async function agregarZona(c: PoolClient, x: { staff: string; ciudad: string | null; tipo: string; nombre: string; zips: unknown; geojson?: string | null; motivo: string }): Promise<Res<{ id: string }>> {
  const m = motivoOk(x.motivo), nombre = typeof x.nombre === "string" ? x.nombre.trim() : "";
  if (!UUID.test(x.staff)) return no("No encontré tu cuenta.", "I couldn't find your account.");
  if (!esZonaAlcohol(x.tipo)) return no("Elige el tipo de zona.", "Choose the area type.");
  if (nombre.length < 2 || nombre.length > 120) return no("Escribe el nombre de la zona.", "Write the area name.");
  if (!m) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  const zips = Array.isArray(x.zips) ? [...new Set(x.zips.map((z) => String(z).trim()))] : [];
  if (zips.length > 200 || !zips.every((z) => ZIP.test(z))) return no("Los códigos postales son de 5 números.", "ZIP codes have 5 digits.");
  const geo = typeof x.geojson === "string" && x.geojson.trim() ? x.geojson.trim() : null;
  if (geo !== null && geo.length > 500_000) return no("El polígono es demasiado grande.", "The polygon is too large.");
  if (!zips.length && !geo) return no("Pon al menos un código postal o un polígono.", "Add at least one ZIP code or a polygon.");
  if (x.ciudad !== null && !(await c.query(`select 1 from cities where id = $1`, [x.ciudad])).rowCount) return no("Esa ciudad no existe.", "That city does not exist.");
  if (!(await esEquipoDe(c, x.staff, x.ciudad))) return no("Las zonas las pone el equipo de To'Latino de esa ciudad.", "The To'Latino team for that city adds the areas.");
  if (geo !== null && !(await poligonoValido(c, geo))) return no("El polígono no es válido.", "The polygon is not valid.");
  await ponerAcceso(c, { equipo: x.staff });
  const id = (await c.query<{ id: string }>(
      `insert into alcohol_zonas_sin_entrega (city_id, kind, name, geom, zips, reason, created_by)
       values ($1, $2, $3, case when $4::text is null then null else st_multi(st_setsrid(st_geomfromgeojson($4::text), 4326))::geography end, $5::text[], $6, $7::uuid)
       returning id::text`, [x.ciudad, x.tipo, nombre, geo, zips, m, x.staff])).rows[0]!.id;
  await auditar(c, x.staff, "alcohol.zona_agregar", "alcohol_area", id, x.ciudad, null, { zona: nombre, codigos: zips.length, poligono: geo !== null ? "sí" : "no" }, m);
  return { ok: true, id };
}
/* Retirar una zona (una vez; queda en la lista como retirada). */
export async function retirarZona(c: PoolClient, x: { staff: string; id: string; motivo: string }): Promise<Res> {
  const m = motivoOk(x.motivo);
  if (!UUID.test(x.staff) || !ID.test(x.id)) return no("Esa zona no existe.", "That area does not exist.");
  if (!m) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  const z = (await c.query<{ nombre: string; ciudad: string | null; activa: boolean }>(`select name as nombre, city_id as ciudad, status = 'active' as activa from alcohol_zonas_sin_entrega where id = $1::bigint for update`, [x.id])).rows[0];
  if (!z) return no("Esa zona no existe.", "That area does not exist.");
  if (!z.activa) return no("Esa zona ya está retirada.", "That area is already retired.");
  if (!(await esEquipoDe(c, x.staff, z.ciudad))) return no("Las zonas las retira el equipo de To'Latino de esa ciudad.", "The To'Latino team for that city retires the areas.");
  await ponerAcceso(c, { equipo: x.staff });
  await c.query(`update alcohol_zonas_sin_entrega set status = 'retired', retired_by = $2::uuid, retired_reason = $3 where id = $1::bigint`, [x.id, x.staff, m]);
  await auditar(c, x.staff, "alcohol.zona_retirar", "alcohol_area", x.id, z.ciudad, { zona: z.nombre, estado: "activa" }, { zona: z.nombre, estado: "retirada" }, m);
  return { ok: true };
}

/* ¿Se puede entregar alcohol en esta dirección? null = sí; si no, el motivo (fuera de PA, sin ubicación exacta o dentro de una zona). De la base. */
export type DireccionProhibida = { motivo: MotivoDireccion; zona: string | null; nombre: string | null };
export async function direccionProhibida(c: Q, d: { lat: number | null; lng: number | null; zip: string | null; estado: string | null; calidad: string | null }): Promise<DireccionProhibida | null> {
  const punto = typeof d.lat === "number" && typeof d.lng === "number" && Number.isFinite(d.lat) && Number.isFinite(d.lng) && Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180;
  const r = (await c.query<{ p: { motivo: MotivoDireccion; zona: number | null; nombre: string | null } | null }>(
    `select alcohol_direccion_prohibida(case when $1::boolean then st_setsrid(st_makepoint($3::float8, $2::float8), 4326)::geography end, $4, $5, $6) as p`,
    [punto, punto ? d.lat : null, punto ? d.lng : null, d.zip && ZIP.test(d.zip) ? d.zip : null, d.estado, d.calidad])).rows[0]?.p;
  return r ? { motivo: r.motivo, zona: r.zona == null ? null : String(r.zona), nombre: r.nombre } : null;
}
/* La misma pregunta para una dirección guardada de la persona (user_addresses): su punto, código postal, estado y calidad. */
export async function direccionProhibidaDe(c: Q, direccion: string): Promise<DireccionProhibida | null> {
  if (!UUID.test(direccion)) return { motivo: "ubicacion", zona: null, nombre: null };
  const r = (await c.query<{ p: { motivo: MotivoDireccion; zona: number | null; nombre: string | null } | null }>(
    `select alcohol_direccion_prohibida(a.geo, a.zip, a.state, a.geo_quality) as p from user_addresses a where a.id = $1::uuid`, [direccion])).rows[0];
  if (!r) return { motivo: "ubicacion", zona: null, nombre: null };
  return r.p ? { motivo: r.p.motivo, zona: r.p.zona == null ? null : String(r.p.zona), nombre: r.p.nombre } : null;
}
