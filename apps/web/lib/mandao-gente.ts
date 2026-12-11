import "server-only";
import { cifrar, descifrar, huella } from "./cifrado";
import { normalizarTelefono } from "./cuenta";
import { db } from "./db";
import { puntoFinal } from "./direcciones";
import { destinoEEUU } from "./llamada-puente";
import type { Punto } from "./ruta-servidor";

/* 9w-11s · «Tu gente» (mandao_contacts, 0277): las personas a quienes alguien manda o de quienes recibe un Mandao. Privada de cada persona: solo la ve
   quien la guardó (cada consulta lleva su user_id de la SESIÓN). El teléfono se guarda CIFRADO con su huella y sus dos últimos dígitos; sale «••23» y nada
   más. Lo descifra SOLO personaDeContacto, para crear el Mandao en el servidor (crearEnvio lo vuelve a cifrar en shipment_parties): nunca va a una
   pantalla (guardián telefonoNuncaSale). La dirección la ubica el servidor (puntoFinal: el pin vale solo cerca de lo que ubicó). Quitar = estado. Las
   pantallas llegan aquí por lib/mandao-cliente.ts (la interfaz). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
const limpio = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n);

export type LugarIn = { calle: string; apto?: string | null; zip: string; notas?: string | null; pin?: { lat: number; lng: number } | null };
export type Contacto = {
  id: string; nombre: string; primero: string; iniciales: string; comoLeDices: string | null; tel: string;
  direccion: { calle: string; apto: string | null; zip: string; notas: string | null } | null; lejos: boolean;
};
export type ContactoNuevo = { nombre: string; comoLeDices?: string | null; telefono: string; lugar?: LugarIn | null; ciudad: string };
/* Lo que crearEnvio necesita de una persona (con su teléfono en claro: solo dentro del servidor). */
export type PersonaServidor = { nombre: string; telefono: string; lugar: { calle: string; apto: string | null; zip: string; notas: string | null; punto: Punto } | null };

/* Una dirección escrita, ubicada por el servidor. null = no se pudo ubicar (o el pin se alejó de lo ubicado). */
export async function ubicarLugar(l: LugarIn | null | undefined): Promise<{ calle: string; apto: string | null; zip: string; notas: string | null; punto: Punto } | null> {
  if (!l) return null;
  const calle = limpio(l.calle, 200), zip = String(l.zip ?? "");
  if (calle.length < 4 || calle.length > 120 || !/^\d{5}$/.test(zip)) return null;
  const apto = l.apto ? limpio(l.apto, 40) : null, notas = l.notas ? limpio(l.notas, 400) : null;
  if ((apto && apto.length > 20) || (notas && notas.length > 160)) return null;
  const pin = l.pin && Number.isFinite(l.pin.lat) && Number.isFinite(l.pin.lng) && Math.abs(l.pin.lat) <= 90 && Math.abs(l.pin.lng) <= 180 ? { lat: l.pin.lat, lng: l.pin.lng } : null;
  const p = await puntoFinal(db(), calle, zip, pin);
  if (p.error || p.lat == null || p.lng == null) return null;
  return { calle, apto: apto || null, zip, notas: notas || null, punto: { lat: p.lat, lng: p.lng } };
}

/* Su código postal es de la ciudad del contacto (cities.zips: lo mismo con lo que el Mandao revisa cada dirección, fueraDeLaCiudad de mandao-cliente.ts). */
async function zipEnCiudad(ciudad: string, zip: string): Promise<boolean> {
  return !!(await db().query<{ ok: boolean }>(`select coalesce((select $2::text = any (c.zips) from cities c where c.id = $1), false) as ok`, [ciudad, zip])).rows[0]?.ok;
}
const FUERA = () => no("Esa dirección no está en tu ciudad. Escribe una de tu ciudad.", "That address isn't in your city. Enter one in your city.");

const PRIMERO = (x: string) => `split_part(btrim(${x}), ' ', 1)`;
const INICIALES = (x: string) => `upper(left(split_part(btrim(${x}), ' ', 1), 1) || coalesce(left(nullif(split_part(btrim(${x}), ' ', 2), ''), 1), ''))`;

/* Tus personas activas, las más usadas primero (hasta 100: el tope de la base). `lejos`: desde tu dirección predeterminada, en línea recta (siempre ≤ la
   ruta), ya pasa de la distancia máxima de la ciudad del contacto: un aviso para la lista; el precio y el «muy lejos» de verdad los da cotizarMandao. */
export async function tuGente(userId: string): Promise<Contacto[]> {
  if (!UUIDRE.test(String(userId))) return [];
  return (await db().query<Contacto>(
    `select c.id::text, c.name as nombre, ${PRIMERO("c.name")} as primero, ${INICIALES("c.name")} as iniciales, c.nickname as "comoLeDices", '••' || c.phone_last2 as tel,
            case when c.street is null then null else jsonb_build_object('calle', c.street, 'apto', c.apt, 'zip', c.zip, 'notas', c.instructions) end as direccion,
            coalesce(c.geo is not null and casa.geo is not null and st_distance(c.geo, casa.geo) / 1609.344 > (select r.max_miles from reparto_tarifa_vigente(c.city_id) r), false) as lejos
       from mandao_contacts c
       left join lateral (select a.geo from user_addresses a where a.user_id = c.user_id and a.removed_at is null and a.geo is not null order by a.is_default desc, a.created_at limit 1) casa on true
      where c.user_id = $1::uuid and c.status = 'active'
      order by c.last_used_at desc nulls last, c.id desc limit 100`, [userId])).rows;
}

/* Agregar a alguien. El mismo teléfono otra vez = la misma persona (su id, yaEstaba). */
export async function agregarContacto(userId: string, c: ContactoNuevo): Promise<{ ok: true; id: string; yaEstaba: boolean } | { ok: false; msg: Bi }> {
  if (!UUIDRE.test(String(userId))) return no("Entra a tu cuenta.", "Sign in to your account.");
  const nombre = limpio(c?.nombre, 80).replace(/\d{3,}/g, "").trim();
  if (nombre.length < 2 || nombre.length > 40) return no("Escribe su nombre (de 2 a 40 letras).", "Write their name (2 to 40 characters).");
  const apodo = c?.comoLeDices ? limpio(c.comoLeDices, 40) : null;
  if (apodo && apodo.length > 20) return no("«Cómo le dices» va hasta 20 letras.", "\"What you call them\" goes up to 20 characters.");
  const tel = normalizarTelefono(String(c?.telefono ?? ""));
  // 9w-12h2 (M1) · Solo un teléfono de EE. UU. continental (la lista blanca de llamada-puente.ts › destinoEEUU): el link sale por SMS a este número.
  if (!tel || !destinoEEUU(tel)) return no("Escribe un teléfono de EE. UU. de 10 números.", "Enter a 10-digit U.S. phone number.");
  const yo = (await db().query<{ tel: string | null }>(`select phone as tel from users where id = $1::uuid`, [userId])).rows[0];
  if (!yo) return no("Entra a tu cuenta.", "Sign in to your account.");
  if (yo.tel === tel) return no("Ese es tu propio teléfono.", "That's your own phone number.");
  if (!(await db().query(`select 1 from cities where id = $1`, [String(c?.ciudad ?? "")])).rowCount) return no("Elige tu ciudad.", "Choose your city.");
  const lugar = c?.lugar ? await ubicarLugar(c.lugar) : null;
  if (c?.lugar && !lugar) return no("No encontramos esa dirección. Revísala o mueve el pin a la puerta.", "We couldn't find that address. Check it or move the pin to the door.");
  if (lugar && !(await zipEnCiudad(String(c.ciudad), lugar.zip))) return FUERA();
  const h = huella(tel);
  try {
    const r = (await db().query<{ id: string }>(
      `insert into mandao_contacts (user_id, city_id, name, nickname, phone_enc, phone_hash, phone_last2, street, apt, zip, instructions, geo)
       values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
               case when $12::float8 is null then null else st_setsrid(st_makepoint($12::float8, $13::float8), 4326)::geography end)
       on conflict (user_id, phone_hash) where status = 'active' do nothing returning id::text`,
      [userId, c.ciudad, nombre, apodo || null, cifrar(tel), h, tel.slice(-2), lugar?.calle ?? null, lugar?.apto ?? null, lugar?.zip ?? null, lugar?.notas ?? null,
        lugar?.punto.lng ?? null, lugar?.punto.lat ?? null])).rows[0];
    if (r) return { ok: true, id: r.id, yaEstaba: false };
  } catch (e) {
    if (/^mandao: tu gente llega hasta 100/.test(String((e as Error)?.message))) return no("Tu gente llega hasta 100 personas. Quita a alguien para agregar.", "Your people list goes up to 100. Remove someone to add.");
    throw e;
  }
  const ya = (await db().query<{ id: string }>(`select id::text from mandao_contacts where user_id = $1::uuid and phone_hash = $2 and status = 'active'`, [userId, h])).rows[0];
  return ya ? { ok: true, id: ya.id, yaEstaba: true } : no("Vuelve a intentarlo.", "Try again.");
}

/* Editar a una persona TUYA y viva: cómo le dices y su dirección (null = sin dirección). Su nombre y su teléfono no cambian (el disparador de la base: otra persona =
   otra fila). De otra persona: no existe. El servidor ubica la dirección y la pone en la ciudad de la persona; nada de esto sale del servidor con el teléfono. */
export async function editarContacto(userId: string, id: string, c: { comoLeDices?: string | null; lugar?: LugarIn | null }): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const NADA = no("Esa persona ya no está.", "That person is no longer there.");
  if (!UUIDRE.test(String(userId)) || !ID.test(String(id))) return NADA;
  const apodo = c?.comoLeDices ? limpio(c.comoLeDices, 40) : null;
  if (apodo && apodo.length > 20) return no("«Cómo le dices» va hasta 20 letras.", "\"What you call them\" goes up to 20 characters.");
  const ya = (await db().query<{ ciudad: string; calle: string | null; zip: string | null }>(`select city_id as ciudad, street as calle, zip from mandao_contacts where id = $1::bigint and user_id = $2::uuid and status = 'active'`, [id, userId])).rows[0];
  if (!ya) return NADA;
  // Misma calle y mismo código postal y sin pin nuevo: se conserva el punto guardado (también el pin que la persona puso a mano); solo cambian el apartamento y cómo llegar.
  const l = c?.lugar;
  if (l && ya.calle && ya.zip && !l.pin && limpio(l.calle, 200) === ya.calle && String(l.zip ?? "") === ya.zip) {
    const apto = l.apto ? limpio(l.apto, 40) : null, notas = l.notas ? limpio(l.notas, 400) : null;
    if ((apto && apto.length > 20) || (notas && notas.length > 160)) return no("No encontramos esa dirección. Revísala o mueve el pin a la puerta.", "We couldn't find that address. Check it or move the pin to the door.");
    const k = (await db().query(`update mandao_contacts set nickname = $3, apt = $4, instructions = $5 where id = $1::bigint and user_id = $2::uuid and status = 'active'`, [id, userId, apodo || null, apto || null, notas || null])).rowCount;
    return k ? { ok: true } : NADA;
  }
  const lugar = l ? await ubicarLugar(l) : null;
  if (l && !lugar) return no("No encontramos esa dirección. Revísala o mueve el pin a la puerta.", "We couldn't find that address. Check it or move the pin to the door.");
  if (lugar && !(await zipEnCiudad(ya.ciudad, lugar.zip))) return FUERA();
  const n = (await db().query(
    `update mandao_contacts set nickname = $3, street = $4, apt = $5, zip = $6, instructions = $7,
            geo = case when $8::float8 is null then null else st_setsrid(st_makepoint($8::float8, $9::float8), 4326)::geography end
      where id = $1::bigint and user_id = $2::uuid and status = 'active'`,
    [id, userId, apodo || null, lugar?.calle ?? null, lugar?.apto ?? null, lugar?.zip ?? null, lugar?.notas ?? null, lugar?.punto.lng ?? null, lugar?.punto.lat ?? null])).rowCount;
  return n ? { ok: true } : NADA;
}

/* Quitar (una vez; nada se borra). De otra persona: no existe. */
export async function quitarContacto(userId: string, id: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(id))) return no("Esa persona ya no está.", "That person is no longer there.");
  const n = (await db().query(`update mandao_contacts set status = 'removed' where id = $1::bigint and user_id = $2::uuid and status = 'active'`, [id, userId])).rowCount;
  return n ? { ok: true } : no("Esa persona ya no está.", "That person is no longer there.");
}

/* La persona de un contacto TUYO y vivo, para crear el Mandao (solo servidor: lleva el teléfono en claro). `conLugar`: con su dirección guardada. */
export async function personaDeContacto(userId: string, id: string): Promise<(PersonaServidor & { id: string; ciudad: string }) | null> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(id))) return null;
  const c = (await db().query<{ id: string; ciudad: string; nombre: string; enc: Buffer; calle: string | null; apto: string | null; zip: string | null; notas: string | null; lat: number | null; lng: number | null }>(
    `select id::text, city_id as ciudad, name as nombre, phone_enc as enc, street as calle, apt as apto, zip, instructions as notas, st_y(geo::geometry) as lat, st_x(geo::geometry) as lng
       from mandao_contacts where id = $1::bigint and user_id = $2::uuid and status = 'active'`, [id, userId])).rows[0];
  const telefono = c ? descifrar(c.enc) : null;
  if (!c || !telefono) return null;
  return { id: c.id, ciudad: c.ciudad, nombre: c.nombre, telefono,
    lugar: c.calle && c.zip && c.lat != null && c.lng != null ? { calle: c.calle, apto: c.apto, zip: c.zip, notas: c.notas, punto: { lat: c.lat, lng: c.lng } } : null };
}

/* Los contactos que se usaron en un Mandao suben en la lista (uso + 1, la hora). */
export async function usarContactos(userId: string, ids: string[]): Promise<void> {
  const v = ids.filter((x) => ID.test(String(x)));
  if (!UUIDRE.test(String(userId)) || !v.length) return;
  await db().query(`update mandao_contacts set uses = uses + 1, last_used_at = now() where user_id = $1::uuid and status = 'active' and id = any ($2::bigint[])`, [userId, v]);
}
