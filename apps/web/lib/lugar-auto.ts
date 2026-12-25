import "server-only";
import type { PoolClient } from "pg";
import { puntoFinal, PIN_MAX_M } from "./direcciones";
import { ZONA_GRADOS } from "./punto";
import { soloLectura } from "./vista-equipo";
import { CON_PRECIO_CATALOGO, CONTROL_OK } from "./visible-publico";

/* Servicios de Auto a domicilio y urgencias en carretera (mandato C, migración 0488): el lugar donde está el carro. ÚNICA puerta que lee
   operations.address_text / address_ref / address_geom y sus hermanas de service_requests (además de quien escribe la cita o la solicitud).
   Como YourMechanic y Spiffy (el mecánico va a donde está el carro, con la dirección y una referencia) y Urgently / Honk (la grúa ve el punto
   exacto solo al aceptar; antes, la zona y la distancia): el punto exacto solo lo ve el negocio que acepta o confirma, nunca la vista de solo
   lectura del equipo; los demás, la zona aproximada (~500 m, ZONA_PUNTO) y las millas. Las direcciones se resuelven con nuestra base
   (lib/direcciones.ts puntoFinal, sin terceros) y la nueva no se guarda en Mis direcciones. */

type Q = { query: PoolClient["query"] };
type Bi = { es: string; en: string };

export type EntradaLugar = ({ dir: string } | { street: string; zip: string; pin?: { lat: number; lng: number } | null }) & { ref?: string | null };
export type Lugar = { texto: string; ref: string | null; lat: number; lng: number; ciudad: string | null;
  /* C-2b · Traslado (modo «tr»): el destino (tow_dest y dest_geom). Solo lo llevan lugarMio (la persona dueña) y usarPre (la cita que nace del traslado). */
  dest?: LugarDestino | null };
export type LugarDestino = { texto: string; lat: number; lng: number };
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
/* BEL-4 · La misma falta cuando quien va es una persona de Belleza a la dirección de la clienta. */
export const SIN_DIR: Bi = { es: "Falta la dirección a donde van. Elige una tuya o escribe otra.", en: "The address they go to is missing. Pick one of yours or type another." };
const NO_EXISTE: Bi = { es: "Esa dirección no existe.", en: "That address does not exist." };
const NO_NEGOCIO: Bi = { es: "Ese negocio no existe.", en: "That business does not exist." };
/* 24 dic · El negocio todavía no puso su punto en el mapa: no se sabe hasta dónde va, así que no atiende a domicilio. No es que la dirección quede fuera. */
const sinPunto = (negocio: string): Bi => ({ es: `${negocio} todavía no puede atender a domicilio.`, en: `${negocio} can’t do home service yet.` });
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
   resuelta en el servidor. Si llega el negocio, el punto tiene que quedar dentro de su zona (estricto: sin punto del negocio, no atiende ahí).
   C-2b · zipCentro (solo el DESTINO de un traslado, que se llama sin negocio): nuestra base de calles es de Pensilvania y la de códigos postales del país
   (decisión del 21 dic, cambio 14). Si la calle nueva no se ubica pero su código postal existe (geo_zips), vale el centro del código postal: el texto
   se guarda tal cual y solo las millas salen de ese centro. Un código postal que no existe se rechaza igual. El ORIGEN sigue la regla estricta. */
export async function lugarDe(c: Q, userId: string, entrada: EntradaLugar, negocio?: string, o?: { zipCentro?: boolean }): Promise<ResLugar> {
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
    let ulat = u.lat, ulng = u.lng;
    if ((ulat == null || ulng == null) && o?.zipCentro && negocio === undefined) {
      const z = (await c.query<{ lat: number; lng: number }>(`select st_y(geom) as lat, st_x(geom) as lng from geo_zips where zip = $1`, [zip])).rows[0];
      if (z) { ulat = Number(z.lat); ulng = Number(z.lng); }
    }
    if (ulat == null || ulng == null) return { ok: false, msg: NO_EXISTE };
    texto = limpio(`${street}, ${zip}`, MAX_TEXTO); lat = ulat; lng = ulng;
    ciudad = (await c.query<{ id: string }>(`select id from cities where $1 = any(zips) limit 1`, [zip])).rows[0]?.id ?? null;
  }
  if (!enRango(lat, lng)) return { ok: false, msg: SIN_LUGAR };
  if (negocio !== undefined) { const z = await zonaNegocio(c, negocio, lat, lng); if (!z.ok) return { ok: false, msg: z.msg }; }
  return { ok: true, lugar: { texto, ref, lat, lng, ciudad } };
}

/* BEL-4 · Belleza a domicilio: cómo atiende (businesses.operation: «Voy a domicilio» = casa, «Tengo local y también voy» = ambos) y si ya se puede reservar así en
   línea. Hace falta SU radio (el de fábrica no vale: nadie eligió esas millas) y su punto en el mapa. En las demás categorías, y con solo local, null. */
export type Domicilio = { modo: "casa" | "ambos"; listo: boolean };
export const DOMICILIO_LISTO = (b: string) => `(${b}.service_radius_mi is not null and ${b}.geo is not null)`;
export async function domicilioDe(c: Q, negocio: string): Promise<Domicilio | null> {
  return (await c.query<Domicilio>(`select b.operation as modo, ${DOMICILIO_LISTO("b")} as listo from businesses b where b.id = $1 and b.category_id = 'NEG-BELL' and b.operation in ('casa', 'ambos')`, [negocio])).rows[0] ?? null;
}

/* Los avisos de lugarDe hablan del carro; a quien pide que vayan a su casa se le dice «esa dirección». */
const dePersona = (m: Bi): Bi => (m === SIN_LUGAR ? SIN_DIR : /carro/.test(m.es) ? { es: `El pin quedó muy lejos de esa dirección. Ponlo en la puerta (hasta ${PIN_MAX_M} m).`, en: `The pin is too far from that address. Put it at the door (within ${PIN_MAX_M} m).` } : m);

/* BEL-4 · La dirección de una cita de Belleza a domicilio, en la transacción que la crea: suya o que exista, dentro de la zona del negocio, y con cada servicio permitido en ese estado. */
export async function lugarDomicilio(c: Q, userId: string, entrada: EntradaLugar | null | undefined, negocio: string, items: string[]): Promise<ResLugar> {
  if (!entrada) return { ok: false, msg: SIN_DIR };
  const l = await lugarDe(c, userId, entrada, negocio);
  if (!l.ok) return { ok: false, msg: dePersona(l.msg) };
  const { atiendeEnDestino, SIN_PERMISO_AHI } = await import("./estado-cliente");
  for (const it of items) if (!(await atiendeEnDestino(c, it, { texto: l.lugar.texto }))) return { ok: false, msg: SIN_PERMISO_AHI };
  return l;
}
export async function guardarLugar(c: Q, opId: string, l: Lugar): Promise<void> {
  await c.query(`update operations set address_text = $2, address_ref = $3, address_geom = st_setsrid(st_point($4::float8, $5::float8), 4326)::geography where id = $1::bigint`, [opId, l.texto, l.ref, l.lng, l.lat]);
}

/* LA regla de la zona del negocio (estricta: sin punto del negocio, no atiende ahí). La usan lugarDe al enviar y zonaLugar al elegir: una sola regla. */
export async function zonaNegocio(c: Q, negocio: string, lat: number, lng: number): Promise<{ ok: true } | { ok: false; msg: Bi; fuera?: false }> {
  // Sin «fuera: false» = el negocio existe, tiene su punto y la dirección queda fuera de su zona.
    const b = (await c.query<{ name: string; punto: boolean; dentro: boolean }>(
      `select b.name, b.geo is not null as punto, (b.geo is not null and st_dwithin(st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, b.geo_publico, coalesce(b.service_radius_mi, ${RADIO_DEF_MI}) * ${MILLA_M})) as dentro
         from businesses b where b.id = $1`, [negocio, lng, lat])).rows[0];
    if (!b) return { ok: false, msg: NO_NEGOCIO, fuera: false };
    if (!b.punto) return { ok: false, msg: sinPunto(b.name), fuera: false };
    if (!b.dentro) return { ok: false, msg: fuera(b.name) };
    return { ok: true };
}

/* Zona al ELEGIR (como DoorDash y Uber Eats marcan la dirección fuera del área antes del pago; YourMechanic y Spiffy miran el código postal en el
   primer paso): solo lectura, por la misma puerta (lugarDe resuelve; zonaNegocio compara). No devuelve el punto ni la dirección: solo si queda dentro
   y, si no, el mismo mensaje del envío. «fuera» = resolvió la dirección y queda fuera de la zona (la pantalla lo dice así en la línea de «falta»). */
export type ResZona = { ok: true } | { ok: false; msg: Bi; fuera: boolean };
export async function zonaLugar(c: Q, userId: string, entrada: EntradaLugar | null, negocio: string): Promise<ResZona> {
  const bell = await domicilioDe(c, negocio);
  if (!entrada) return { ok: false, msg: bell ? SIN_DIR : SIN_LUGAR, fuera: false };
  // Solo de un negocio público que atiende servicios (activo, de Auto u Hogar, o de Belleza a domicilio con su radio puesto, con algún servicio a la venta): de cualquier otro no se dice nada, ni su nombre
  // (la misma respuesta que si no existiera). El envío ya lo exige por su lado (el servicio vivo de ese negocio).
  const publico = (await c.query(
    `select 1 from businesses b where b.id = $1 and (b.status = 'active' and b.category_id in ('NEG-AUTO', 'NEG-HOGAR') or b.status = 'active' and $2::boolean)
        and exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")})`, [negocio, bell?.listo === true])).rowCount;
  if (!publico) return { ok: false, msg: NO_NEGOCIO, fuera: false };
  const l = await lugarDe(c, userId, entrada);
  if (!l.ok && bell) return { ok: false, msg: dePersona(l.msg), fuera: false };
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
   si no toca.
   C-2b · Traslado (modo «tr», cambio 2 de la revisión): el destino también tiene su zona aproximada (destZona) y las millas del recorrido origen →
   destino en línea recta (ruta), medidas entre las dos zonas (entre los dos puntos solo con lo exacto). La zona del origen de un traslado la ve el
   candidato mientras su aviso sigue vivo (solicitud 'sent' o 'answered' y su destino 'sent', 'rng' o 'see') o el elegido (accepted_business_id o su
   destino 'used'); destZona y ruta, solo el candidato vivo o con la cita (pendiente o confirmada). Al terminar su cita, el elegido conserva solo la zona
   del origen y nada del destino. Un destino 'closed' o una solicitud 'used' o 'cancelled' no devuelve zona. */
export type LugarVista =
  | { exacto: true; texto: string; ref: string | null; dest: string | null; lat: number; lng: number; millas: number | null; destPt: { lat: number; lng: number } | null; ruta: number | null }
  | { exacto: false; zona: { lat: number; lng: number }; millas: number | null; destZona: { lat: number; lng: number } | null; ruta: number | null };
type FilaVista = { ok: boolean; texto: string | null; ref: string | null; dest: string | null; lat: number | null; lng: number | null; zona_lat: number | null; zona_lng: number | null; millas: string | null;
  dlat: number | null; dlng: number | null; dzona_lat: number | null; dzona_lng: number | null; ruta: string | null };
/* La zona aproximada del destino (el mismo redondeo) y su centro, para destZona y la ruta. Solo con «vd» (ver el destino). */
const ZONA_D = `case when x.vd and x.dest_geom is not null then round(st_y(x.dest_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as dzona_lat,
   case when x.vd and x.dest_geom is not null then round(st_x(x.dest_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as dzona_lng`;
const ZONA_D_GEO = `st_setsrid(st_makepoint(round(st_x(x.dest_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}, round(st_y(x.dest_geom::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}), 4326)::geography`;
const DEST_X = `case when x.ok then st_y(x.dest_geom::geometry) end as dlat, case when x.ok then st_x(x.dest_geom::geometry) end as dlng, ${ZONA_D},
   case when x.vd and x.dest_geom is not null then round((st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, case when x.ok then x.dest_geom else ${ZONA_D_GEO} end) / ${MILLA_M})::numeric, 1) end as ruta`;

export async function lugarCita(c: Q, q: { negocio: string; opId: string | number } | { negocio: string; solicitudId: string | number }): Promise<LugarVista | null> {
  const puede = !soloLectura();
  let f: FilaVista | undefined;
  if ("opId" in q) {
    if (!ID.test(String(q.opId))) return null;
    f = (await c.query<FilaVista>(
      `with x as (select o.address_text, o.address_ref, o.address_geom, o.tow_dest, o.dest_geom, b.geo as bgeo, ($3::boolean and o.status = 'confirmed') as ok,
                         o.status in ('pending', 'confirmed') as vd
                    from operations o join businesses b on b.id = o.business_id
                   where o.id = $1::bigint and o.business_id = $2 and o.address_geom is not null)
       select x.ok, case when x.ok then x.address_text end as texto, case when x.ok then x.address_ref end as ref, case when x.ok then x.tow_dest end as dest,
              case when x.ok then st_y(x.address_geom::geometry) end as lat, case when x.ok then st_x(x.address_geom::geometry) end as lng,
              ${ZONA_X}, round((st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, x.bgeo) / ${MILLA_M})::numeric, 1) as millas, ${DEST_X} from x`,
      [String(q.opId), q.negocio, puede])).rows[0];
  } else {
    if (!ID.test(String(q.solicitudId))) return null;
    f = (await c.query<FilaVista>(
      `with x as (select sr.address_text, sr.address_ref, sr.address_geom, sr.tow_dest, sr.dest_geom, b.geo as bgeo,
                         ($3::boolean and exists (select 1 from operations o where o.id = sr.operation_id and o.business_id = $2 and o.status = 'confirmed')) as ok,
                         (sr.status in ('sent', 'answered') and t.status in ('sent', 'rng', 'see')) or exists (select 1 from operations o where o.id = sr.operation_id and o.business_id = $2 and o.status in ('pending', 'confirmed')) as vd
                    from service_requests sr join businesses b on b.id = $2
                    left join lateral (select t.status from request_targets t where t.request_id = sr.id and t.business_id = $2 order by t.id limit 1) t on true
                   where sr.id = $1::bigint and sr.address_geom is not null
                     and (sr.accepted_business_id = $2 or t.status is not null)
                     and (sr.mode <> 'tr' or sr.accepted_business_id = $2 or t.status = 'used' or (sr.status in ('sent', 'answered') and t.status in ('sent', 'rng', 'see'))))
       select x.ok, case when x.ok then x.address_text end as texto, case when x.ok then x.address_ref end as ref, case when x.ok then x.tow_dest end as dest,
              case when x.ok then st_y(x.address_geom::geometry) end as lat, case when x.ok then st_x(x.address_geom::geometry) end as lng,
              ${ZONA_X}, round((st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, x.bgeo) / ${MILLA_M})::numeric, 1) as millas, ${DEST_X} from x`,
      [String(q.solicitudId), q.negocio, puede])).rows[0];
  }
  if (!f) return null;
  const millas = f.millas == null ? null : Number(f.millas), ruta = f.ruta == null ? null : Number(f.ruta);
  if (f.ok && f.texto != null && f.lat != null && f.lng != null)
    return { exacto: true, texto: f.texto, ref: f.ref, dest: f.dest, lat: Number(f.lat), lng: Number(f.lng), millas, destPt: f.dlat != null && f.dlng != null ? { lat: Number(f.dlat), lng: Number(f.dlng) } : null, ruta };
  if (f.zona_lat == null || f.zona_lng == null) return null;
  return { exacto: false, zona: { lat: Number(f.zona_lat), lng: Number(f.zona_lng) }, millas, destZona: f.dzona_lat != null && f.dzona_lng != null ? { lat: Number(f.dzona_lat), lng: Number(f.dzona_lng) } : null, ruta };
}

/* ── La dirección que la persona copió en su cita o en su solicitud (Hogar, la visita de un plan, la urgencia de Hogar, la fiesta en su casa y la recogida de
   un viaje): details.casa, details.donde y details.pickup, y form.casa. La MISMA regla que lugarCita, decidida aquí: la dirección completa y cómo entrar
   salen solo para el negocio de esa cita, mientras está confirmada, y nunca en la vista de solo lectura del equipo. Mientras espera respuesta: las millas
   desde el centro de su zona aproximada (~500 m). Cuando termina, se cancela, vence o no llegó: nada (null). La condición vive en la consulta: lo exacto
   no sale de la base si no toca. «ok» es la misma decisión para lo demás que va con la dirección (el destino de una mudanza, el destinatario de una caja).
   El punto sale de su dirección guardada solo si sigue siendo la misma que se copió (cambiarla después no mueve las millas de una cita). */
export type DirVista = { exacto: true; dir: string; ref: string | null; millas: number | null; llave: boolean | null; entrada: string | null } | { exacto: false; millas: number | null };
type FilaDir = { ok: boolean; dir: string | null; ref: string | null; llave: boolean | null; entrada: string | null; millas: string | null };
const TEXTO_DIR = `concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip)`;
/* Las millas desde el centro de la zona aproximada de un punto (g) hasta el del negocio (bg). */
const MILLAS_ZONA = (g: string, bg: string) => `round((st_distance(st_setsrid(st_makepoint(round(st_x(${g}::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}, round(st_y(${g}::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}), 4326)::geography, ${bg}) / ${MILLA_M})::numeric, 1)`;
/* Para una lista de solicitudes de Hogar (r = service_requests), sin una consulta por fila: las millas de la zona de su casa hasta el negocio que la
   mira (n: el número de su parámetro). Es el punto del propio negocio, en su panel. */
export const millasCasa = (n: 1 | 2) => `(select ${MILLAS_ZONA("a.geo", "y.bgeo")}::float8 from user_homes h join user_addresses a on a.id = h.address_id cross join (select b.geo as bgeo from businesses b where b.id = $${n}) y
   where h.id = r.home_id and h.user_id = r.user_id and ${TEXTO_DIR} = r.form#>>'{casa,dir}')`;

/* BEL-4 · Una cita de Belleza a domicilio (details.dom y sin rubro) guarda su dirección como la de Auto (address_text, address_ref y address_geom), y sale por aquí. */
const DOM_PERSONA = `(o.kind = 'appointment' and o.details->>'dom' = 'true' and not (o.details ? 'rubro'))`;

/* La exacta de Belleza, solo a quien va (la persona de la cita) o al dueño, y con el negocio activo; los demás que atienden «Hoy y pedidos» ven las millas. `mira`: el usuario que la abre. */
const VA_O_DUENO = `(not ${DOM_PERSONA} or (b.status = 'active' and exists (select 1 from business_members v where v.business_id = o.business_id and v.user_id = uuid_o_nulo($4) and v.status = 'active' and (v.kind = 'owner' or v.id = o.member_id))))`;

export async function direccionCita(c: Q, q: { negocio: string; opId: string | number; mira?: string } | { negocio: string; solicitudId: string | number }): Promise<DirVista | null> {
  const puede = !soloLectura(), id = String("opId" in q ? q.opId : q.solicitudId);
  if (!ID.test(id)) return null;
  const f = ("opId" in q
    ? await c.query<FilaDir>(
      `with o as (select o.user_id, o.details as d, ($3::boolean and o.status = 'confirmed' and ${VA_O_DUENO}) as ok, b.geo as bgeo,
                         coalesce(o.details#>>'{casa,dir}', case when o.details#>>'{donde,k}' = 'casa' then o.details#>>'{donde,t}' end, o.details#>>'{pickup,t}', case when ${DOM_PERSONA} then o.address_text end) as dir,
                         case when ${DOM_PERSONA} then o.address_ref end as nota, case when ${DOM_PERSONA} then o.address_geom end as punto
                    from operations o join businesses b on b.id = o.business_id
                   where o.id = $1::bigint and o.business_id = $2 and o.status in ('pending', 'change_proposed', 'confirmed')),
            x as (select o.*, coalesce(o.punto, (select a.geo from user_addresses a where a.user_id = o.user_id and ${TEXTO_DIR} = o.dir
                                  and (a.id in (uuid_o_nulo(o.d#>>'{donde,id}'), uuid_o_nulo(o.d#>>'{pickup,id}')) or a.id = (select h.address_id from user_homes h where h.id = uuid_o_nulo(o.d#>>'{casa,id}') and h.user_id = o.user_id)) limit 1)) as g from o)
       select x.ok, case when x.ok then x.dir end as dir, case when x.ok and x.d ? 'casa' then x.d->>'acceso' = 'llave' end as llave, case when x.ok and x.d->>'acceso' = 'llave' then x.d->>'accesoNota' end as entrada, case when x.ok then x.nota end as ref,
              ${MILLAS_ZONA("x.g", "x.bgeo")} as millas from x where x.dir is not null`, [id, q.negocio, puede, q.mira ?? ""])
    : await c.query<FilaDir>(
      `with x as (select r.form#>>'{casa,dir}' as dir, ($3::boolean and o.id is not null and o.status = 'confirmed') as ok, ${millasCasa(2)} as millas
                    from service_requests r left join operations o on o.id = r.operation_id and o.business_id = $2
                   where r.id = $1::bigint and exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = $2)
                     and (r.operation_id is null or o.status in ('pending', 'change_proposed', 'confirmed')))
       select x.ok, case when x.ok then x.dir end as dir, null::boolean as llave, null::text as entrada, null::text as ref, x.millas from x where x.dir is not null`, [id, q.negocio, puede])).rows[0];
  if (!f) return null;
  const millas = f.millas == null ? null : Number(f.millas);
  return f.ok && f.dir != null ? { exacto: true, dir: f.dir, ref: f.ref, millas, llave: f.llave, entrada: f.entrada } : { exacto: false, millas };
}

/* El cliente dueño siempre ve lo suyo, completo. */
export async function lugarMio(c: Q, userId: string, q: { opId: string | number } | { solicitudId: string | number }): Promise<Lugar | null> {
  const id = String("opId" in q ? q.opId : q.solicitudId);
  if (!ID.test(id)) return null;
  // C-2b · Con el destino de un traslado (tow_dest y dest_geom), también solo de la persona dueña.
  type F = { texto: string; ref: string | null; lat: number; lng: number; ciudad: string | null; dt: string | null; dlat: number | null; dlng: number | null };
  const r = ("opId" in q
    ? await c.query<F>(`select o.address_text as texto, o.address_ref as ref, st_y(o.address_geom::geometry) as lat, st_x(o.address_geom::geometry) as lng, o.city_id as ciudad,
                               o.tow_dest as dt, st_y(o.dest_geom::geometry) as dlat, st_x(o.dest_geom::geometry) as dlng
                          from operations o where o.id = $1::bigint and o.user_id = $2::uuid and o.address_geom is not null`, [id, userId])
    : await c.query<F>(`select s.address_text as texto, s.address_ref as ref, st_y(s.address_geom::geometry) as lat, st_x(s.address_geom::geometry) as lng, s.city_id as ciudad,
                               s.tow_dest as dt, st_y(s.dest_geom::geometry) as dlat, st_x(s.dest_geom::geometry) as dlng
                          from service_requests s where s.id = $1::bigint and s.user_id = $2::uuid and s.address_geom is not null`, [id, userId])).rows[0];
  if (!r) return null;
  const dest = r.dt != null && r.dlat != null && r.dlng != null ? { texto: r.dt, lat: Number(r.dlat), lng: Number(r.dlng) } : null;
  return { texto: r.texto, ref: r.ref, lat: Number(r.lat), lng: Number(r.lng), ciudad: r.ciudad, ...(dest ? { dest } : {}) };
}

/* 24 dic · La visita que vuelve sin cargo va al mismo lugar de la cita original: las dos son de esta persona y del mismo negocio. Dentro de la transacción de quien la guarda. */
export async function copiarLugar(c: Q, userId: string, de: string, a: string) {
  await c.query(`update operations o set address_text = x.address_text, address_ref = x.address_ref, address_geom = x.address_geom, tow_dest = x.tow_dest, dest_geom = x.dest_geom
                   from operations x where o.id = $1::bigint and o.user_id = $3::uuid and x.id = $2::bigint and x.user_id = $3::uuid and x.business_id = o.business_id`, [a, de, userId]);
}
