import "server-only";
import type { PoolClient } from "pg";
import { puntoFinal, PIN_MAX_M } from "./direcciones";
import { ZONA_GRADOS } from "./punto";
import { soloLectura } from "./vista-equipo";

/* Servicios de Auto a domicilio y urgencias en carretera (mandato C, migración 0488): el lugar donde está el carro. ÚNICA puerta que lee
   operations.address_text / address_ref / address_geom y sus hermanas de service_requests (además de quien escribe la cita o la solicitud).
   Como YourMechanic y Spiffy (el mecánico va a donde está el carro, con la dirección y una referencia) y Urgently / Honk (la grúa ve el punto
   exacto solo al aceptar; antes, la zona y la distancia): el punto exacto solo lo ve el negocio que acepta o confirma, nunca la vista de solo
   lectura del equipo; los demás, la zona aproximada (~500 m, ZONA_PUNTO) y las millas. Las direcciones se resuelven con nuestra base
   (lib/direcciones.ts puntoFinal, sin terceros) y la nueva no se guarda en Mis direcciones. */

type Q = { query: PoolClient["query"] };
type Bi = { es: string; en: string };

export type EntradaLugar = ({ dir: string } | { street: string; zip: string; pin?: { lat: number; lng: number } | null }) & { ref?: string | null };
export type Lugar = { texto: string; ref: string | null; lat: number; lng: number; ciudad: string | null };
/* Las direcciones guardadas que la pantalla ofrece para «dónde está tu carro»: sin el punto (el punto no sale del servidor; lugarDe lo lee al enviar). */
export type DirGuardada = { id: string; label: "casa" | "trabajo" | "otra"; street: string; apt: string | null; zip: string; conPunto: boolean; enZona?: boolean };
export type ResLugar = { ok: true; lugar: Lugar } | { ok: false; msg: Bi };

const MAX_TEXTO = 160, MAX_REF = 80, MILLA_M = 1609.344, RADIO_DEF_MI = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID = /^\d{1,18}$/;
/* La zona aproximada (~500 m, el mismo redondeo que ZONA_PUNTO de lib/punto.ts) del lugar guardado, escrita fija para que la consulta se pueda
   comprobar de antemano: zona_lat y zona_lng. */
const ZONA_X = `case when x.address_geom is null then null else round(st_y(x.address_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as zona_lat,
   case when x.address_geom is null then null else round(st_x(x.address_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as zona_lng`;
/* Las millas que ve el negocio antes de confirmar se miden desde esa misma zona (su centro), no desde el punto exacto. */
const ZONA_X_GEO = `st_setsrid(st_makepoint(round(st_x(x.address_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}, round(st_y(x.address_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}), 4326)::geography`;
const limpio = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const enRango = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

const SIN_LUGAR: Bi = { es: "Dinos dónde está tu carro.", en: "Tell us where your car is." };
const NO_EXISTE: Bi = { es: "Esa dirección no existe.", en: "That address does not exist." };
const NO_NEGOCIO: Bi = { es: "Ese negocio no existe.", en: "That business does not exist." };
const fuera = (negocio: string): Bi => ({ es: `Queda fuera de la zona de ${negocio}.`, en: `It is outside ${negocio}'s service area.` });

/* Lo que llega de la pantalla, con forma cerrada: solo { dir, ref } o { street, zip, pin, ref }, cada campo con su tipo y largo; lo demás se descarta.
   Cualquier otra forma = sin lugar (lugarDe lo rechaza con «Dinos dónde está tu carro.»). */
export function entradaLugar(v: unknown): EntradaLugar | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>, ref = typeof o.ref === "string" ? o.ref.slice(0, 200) : null;
  if (typeof o.dir === "string") return { dir: o.dir.slice(0, 36), ref };
  if (typeof o.street !== "string" || typeof o.zip !== "string") return null;
  const p = o.pin && typeof o.pin === "object" ? (o.pin as Record<string, unknown>) : null;
  const pin = p && typeof p.lat === "number" && typeof p.lng === "number" ? { lat: p.lat, lng: p.lng } : null;
  return { street: o.street.slice(0, 200), zip: o.zip.slice(0, 10), pin, ref };
}

/* El lugar del carro que manda el cliente: una dirección guardada SUYA (con punto) o una nueva (calle, código postal y, si movió el pin, el pin),
   resuelta en el servidor. Si llega el negocio, el punto tiene que quedar dentro de su zona (estricto: sin punto del negocio, no atiende ahí). */
export async function lugarDe(c: Q, userId: string, entrada: EntradaLugar, negocio?: string): Promise<ResLugar> {
  const ref = limpio(entrada?.ref, MAX_REF) || null;
  let texto: string, lat: number, lng: number, ciudad: string | null;
  if (entrada && "dir" in entrada) {
    if (!UUID.test(String(entrada.dir))) return { ok: false, msg: NO_EXISTE };
    const a = (await c.query<{ street: string; apt: string | null; zip: string; lat: number | null; lng: number | null; city: string | null }>(
      `select a.street, a.apt, a.zip, st_y(a.geo::geometry) as lat, st_x(a.geo::geometry) as lng,
              coalesce(a.city_id, (select ci.id from cities ci where a.zip = any(ci.zips) limit 1)) as city
         from user_addresses a where a.id = $1::uuid and a.user_id = $2::uuid and a.removed_at is null`, [entrada.dir, userId])).rows[0];
    if (!a) return { ok: false, msg: NO_EXISTE };
    if (a.lat == null || a.lng == null) return { ok: false, msg: SIN_LUGAR };
    texto = limpio(`${a.street}${a.apt ? `, ${a.apt}` : ""}, ${a.zip}`, MAX_TEXTO); lat = Number(a.lat); lng = Number(a.lng); ciudad = a.city;
  } else {
    const street = limpio(entrada && "street" in entrada ? entrada.street : "", 120), zip = limpio(entrada && "zip" in entrada ? entrada.zip : "", 5);
    if (!street && !zip) return { ok: false, msg: SIN_LUGAR };
    if (street.length < 4 || !/\d/.test(street) || !/^\d{5}$/.test(zip)) return { ok: false, msg: NO_EXISTE };
    const p = entrada && "street" in entrada && entrada.pin && typeof entrada.pin === "object" ? { lat: Number(entrada.pin.lat), lng: Number(entrada.pin.lng) } : null;
    if (p && !enRango(p.lat, p.lng)) return { ok: false, msg: SIN_LUGAR };
    const u = await puntoFinal(c, street, zip, p);
    if (u.error) return { ok: false, msg: { es: `El pin quedó muy lejos de esa dirección. Ponlo donde está tu carro (hasta ${PIN_MAX_M} m de la dirección).`, en: `The pin is too far from that address. Put it where your car is (within ${PIN_MAX_M} m of the address).` } };
    if (u.lat == null || u.lng == null) return { ok: false, msg: NO_EXISTE };
    texto = limpio(`${street}, ${zip}`, MAX_TEXTO); lat = u.lat; lng = u.lng;
    ciudad = (await c.query<{ id: string }>(`select id from cities where $1 = any(zips) limit 1`, [zip])).rows[0]?.id ?? null;
  }
  if (!enRango(lat, lng)) return { ok: false, msg: SIN_LUGAR };
  if (negocio !== undefined) { const z = await zonaNegocio(c, negocio, lat, lng); if (!z.ok) return { ok: false, msg: z.msg }; }
  return { ok: true, lugar: { texto, ref, lat, lng, ciudad } };
}

/* LA regla de la zona del negocio (estricta: sin punto del negocio, no atiende ahí). La usan lugarDe al enviar y zonaLugar al elegir: una sola regla. */
async function zonaNegocio(c: Q, negocio: string, lat: number, lng: number): Promise<{ ok: true } | { ok: false; msg: Bi; fuera?: false }> {
  // Sin «fuera: false» = el negocio existe y el punto queda fuera de su zona.
    const b = (await c.query<{ name: string; dentro: boolean }>(
      `select b.name, (b.geo is not null and st_dwithin(st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, b.geo_publico, coalesce(b.service_radius_mi, ${RADIO_DEF_MI}) * ${MILLA_M})) as dentro
         from businesses b where b.id = $1`, [negocio, lng, lat])).rows[0];
    if (!b) return { ok: false, msg: NO_NEGOCIO, fuera: false };
    if (!b.dentro) return { ok: false, msg: fuera(b.name) };
    return { ok: true };
}

/* Zona al ELEGIR (como DoorDash y Uber Eats marcan la dirección fuera del área antes del pago; YourMechanic y Spiffy miran el código postal en el
   primer paso): solo lectura, por la misma puerta (lugarDe resuelve; zonaNegocio compara). No devuelve el punto ni la dirección: solo si queda dentro
   y, si no, el mismo mensaje del envío. «fuera» = resolvió la dirección y queda fuera de la zona (la pantalla lo dice así en la línea de «falta»). */
export type ResZona = { ok: true } | { ok: false; msg: Bi; fuera: boolean };
export async function zonaLugar(c: Q, userId: string, entrada: EntradaLugar | null, negocio: string): Promise<ResZona> {
  if (!entrada) return { ok: false, msg: SIN_LUGAR, fuera: false };
  // Solo de un negocio público que atiende servicios (activo, de Auto u Hogar, con algún servicio a la venta): de cualquier otro no se dice nada, ni su nombre
  // (la misma respuesta que si no existiera). El envío ya lo exige por su lado (el servicio vivo de ese negocio).
  const publico = (await c.query(
    `select 1 from businesses b where b.id = $1 and b.status = 'active' and b.category_id in ('NEG-AUTO', 'NEG-HOGAR')
        and exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live')`, [negocio])).rowCount;
  if (!publico) return { ok: false, msg: NO_NEGOCIO, fuera: false };
  const l = await lugarDe(c, userId, entrada);
  if (!l.ok) return { ok: false, msg: l.msg, fuera: false };
  const z = await zonaNegocio(c, negocio, l.lugar.lat, l.lugar.lng);
  return z.ok ? { ok: true } : { ok: false, msg: z.msg, fuera: z.fuera !== false };
}

/* Las direcciones guardadas de esa persona para «dónde está tu carro» de ESTE negocio: sin el punto, y con enZona (la misma regla de zonaLugar).
   Son pocas (Mis direcciones guarda hasta 20) y casi siempre 1 a 3. */
export async function dirsCarro(c: Q, userId: string, negocio: string, dirs: { id: string; label: DirGuardada["label"]; street: string; apt: string | null; zip: string; lat: number | null }[]): Promise<DirGuardada[]> {
  const out: DirGuardada[] = [];
  for (const d of dirs.slice(0, 20)) {
    const conPunto = d.lat != null;
    const enZona = conPunto ? (await zonaLugar(c, userId, { dir: d.id }, negocio)).ok : false;
    out.push({ id: d.id, label: d.label, street: d.street, apt: d.apt, zip: d.zip, conPunto, enZona });
  }
  return out;
}

/* Lo que el negocio ve del lugar de una cita o de una solicitud. Exacto (dirección, referencia, punto y destino del remolque) solo si es el negocio
   de esa cita mientras está confirmada (o en curso), o el de la cita confirmada que nació de esa urgencia o de ese pre-estimado, y no es la vista de
   solo lectura del equipo. Cuando la cita termina o se cancela, lo exacto deja de salir. Si no: la zona aproximada y las millas.
   Un negocio que no es de esa cita ni recibió esa solicitud no ve nada (null). La condición vive en la consulta: lo exacto no sale de la base
   si no toca. */
export type LugarVista =
  | { exacto: true; texto: string; ref: string | null; dest: string | null; lat: number; lng: number; millas: number | null }
  | { exacto: false; zona: { lat: number; lng: number }; millas: number | null };
type FilaVista = { ok: boolean; texto: string | null; ref: string | null; dest: string | null; lat: number | null; lng: number | null; zona_lat: number | null; zona_lng: number | null; millas: string | null };

export async function lugarCita(c: Q, q: { negocio: string; opId: string | number } | { negocio: string; solicitudId: string | number }): Promise<LugarVista | null> {
  const puede = !soloLectura();
  let f: FilaVista | undefined;
  if ("opId" in q) {
    if (!ID.test(String(q.opId))) return null;
    f = (await c.query<FilaVista>(
      `with x as (select o.address_text, o.address_ref, o.address_geom, o.tow_dest, b.geo as bgeo, ($3::boolean and o.status = 'confirmed') as ok
                    from operations o join businesses b on b.id = o.business_id
                   where o.id = $1::bigint and o.business_id = $2 and o.address_geom is not null)
       select x.ok, case when x.ok then x.address_text end as texto, case when x.ok then x.address_ref end as ref, case when x.ok then x.tow_dest end as dest,
              case when x.ok then st_y(x.address_geom::geometry) end as lat, case when x.ok then st_x(x.address_geom::geometry) end as lng,
              ${ZONA_X}, round((st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, x.bgeo) / ${MILLA_M})::numeric, 1) as millas from x`,
      [String(q.opId), q.negocio, puede])).rows[0];
  } else {
    if (!ID.test(String(q.solicitudId))) return null;
    f = (await c.query<FilaVista>(
      `with x as (select sr.address_text, sr.address_ref, sr.address_geom, sr.tow_dest, b.geo as bgeo,
                         ($3::boolean and exists (select 1 from operations o where o.id = sr.operation_id and o.business_id = $2 and o.status = 'confirmed')) as ok
                    from service_requests sr join businesses b on b.id = $2
                   where sr.id = $1::bigint and sr.address_geom is not null
                     and (sr.accepted_business_id = $2 or exists (select 1 from request_targets t where t.request_id = sr.id and t.business_id = $2)))
       select x.ok, case when x.ok then x.address_text end as texto, case when x.ok then x.address_ref end as ref, case when x.ok then x.tow_dest end as dest,
              case when x.ok then st_y(x.address_geom::geometry) end as lat, case when x.ok then st_x(x.address_geom::geometry) end as lng,
              ${ZONA_X}, round((st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, x.bgeo) / ${MILLA_M})::numeric, 1) as millas from x`,
      [String(q.solicitudId), q.negocio, puede])).rows[0];
  }
  if (!f) return null;
  const millas = f.millas == null ? null : Number(f.millas);
  if (f.ok && f.texto != null && f.lat != null && f.lng != null) return { exacto: true, texto: f.texto, ref: f.ref, dest: f.dest, lat: Number(f.lat), lng: Number(f.lng), millas };
  if (f.zona_lat == null || f.zona_lng == null) return null;
  return { exacto: false, zona: { lat: Number(f.zona_lat), lng: Number(f.zona_lng) }, millas };
}

/* El cliente dueño siempre ve lo suyo, completo. */
export async function lugarMio(c: Q, userId: string, q: { opId: string | number } | { solicitudId: string | number }): Promise<Lugar | null> {
  const id = String("opId" in q ? q.opId : q.solicitudId);
  if (!ID.test(id)) return null;
  type F = { texto: string; ref: string | null; lat: number; lng: number; ciudad: string | null };
  const r = ("opId" in q
    ? await c.query<F>(`select o.address_text as texto, o.address_ref as ref, st_y(o.address_geom::geometry) as lat, st_x(o.address_geom::geometry) as lng, o.city_id as ciudad
                          from operations o where o.id = $1::bigint and o.user_id = $2::uuid and o.address_geom is not null`, [id, userId])
    : await c.query<F>(`select s.address_text as texto, s.address_ref as ref, st_y(s.address_geom::geometry) as lat, st_x(s.address_geom::geometry) as lng, s.city_id as ciudad
                          from service_requests s where s.id = $1::bigint and s.user_id = $2::uuid and s.address_geom is not null`, [id, userId])).rows[0];
  return r ? { texto: r.texto, ref: r.ref, lat: Number(r.lat), lng: Number(r.lng), ciudad: r.ciudad } : null;
}
