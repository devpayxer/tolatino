"use server";
/* 9m · Panel › Tu página › Dirección y mapa (decisión AC): la dirección del negocio con las sugerencias de nuestra base y el pin ajustable en la puerta.
   El servidor decide el punto (la casa, el tramo o la calle de ese código postal; el pin solo cerca de eso, lib/direcciones.ts puntoFinal), guarda la
   dirección y el punto, y lo anota en la auditoría. Lo que el Super Admin corrigió (geo_fixed_*) queda en el historial; gana lo más reciente.
   E (revisión, datos personales) · El taller de Auto o el oficio de Hogar que solo va a domicilio (works_from_home u operation = 'casa') no tiene local: su punto base es su casa.
   Aquí, como en el alta, se guarda SOLO el punto (address = null) y queda «desde casa» (works_from_home = true), así la ficha, el mapa, las millas, la cita
   confirmada y el recibo nunca dan su casa (guardián puntoBaseNuncaExacto). */
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { PIN_MAX_M, puntoFinal } from "@/lib/direcciones";
import { accesoPanel } from "@/lib/panel";
import { direccionNegocio, type DirNegocio } from "@/lib/direccion-negocio";

type Bi = { es: string; en: string };
export type { DirNegocio };
export type ResDirNeg = { ok: true } | { ok: false; mensaje: Bi };
const no = (es: string, en: string): ResDirNeg => ({ ok: false, mensaje: { es, en } });

/* La lectura vive en lib/direccion-negocio.ts (9n-23: la vista del equipo la lee sin esta acción, que exige ser miembro del negocio). */
export async function direccionLeer(negocio: string): Promise<DirNegocio | null> {
  const acc = await accesoPanel(negocio, "page");
  if (!acc) return null;
  return direccionNegocio(negocio);
}

export async function direccionGuardar(negocio: string, x: { calle?: string; zip?: string; pin?: [number, number] | null }): Promise<ResDirNeg> {
  if (!(await mismoOrigen())) return no("No se pudo guardar.", "Could not save.");
  const acc = await accesoPanel(negocio, "page");
  if (!acc) return no("No tienes acceso a esta parte del panel.", "You do not have access to this part of the dashboard.");
  const calle = String(x?.calle ?? "").replace(/\s+/g, " ").trim().slice(0, 120), zip = String(x?.zip ?? "").trim();
  if (calle.length < 4 || !/\d/.test(calle)) return no("Escribe la calle y el número.", "Enter street and number.");
  if (!/^\d{5}$/.test(zip)) return no("El código postal tiene 5 números.", "ZIP has 5 digits.");
  const pin = Array.isArray(x?.pin) && x.pin.length === 2 ? { lat: Number(x.pin[0]), lng: Number(x.pin[1]) } : null;
  return tx(async (c) => {
    const b = (await c.query<{ address: string | null; estado: string | null; deCiudad: string; lat: number | null; lng: number | null; city_id: string; casa: boolean }>(
      `select address, state as estado, (select c.state from cities c where c.id = city_id) as "deCiudad", st_y(geo::geometry) as lat, st_x(geo::geometry) as lng, city_id, (category_id in ('NEG-AUTO', 'NEG-HOGAR') and (works_from_home or operation = 'casa')) as casa
         from businesses where id = $1 for update`, [negocio])).rows[0];
    if (!b) return no("Ese negocio no existe.", "That business does not exist.");
    const u = await puntoFinal(c, calle, zip, pin);
    if (u.error) return no(`El pin quedó muy lejos de esa dirección. Ponlo en la puerta (hasta ${PIN_MAX_M} m).`, `The pin is too far from that address. Put it at the door (within ${PIN_MAX_M} m).`);
    if (u.lat == null || u.lng == null) return no("No encontramos esa dirección en el mapa. Revisa la calle, el número y el código postal.", "We could not find that address on the map. Check the street, number and ZIP code.");
    // 0788 · Todavía no se admite un negocio en otro estado que su ciudad (la base también lo corta): faltan cobros por adaptar.
    if (u.estado && u.estado !== b.deCiudad) return no("Esa dirección está en otro estado que tu ciudad. Todavía no podemos cobrar bien ahí: escríbele a Soporte.", "That address is in a different state than your city. We can’t charge correctly there yet: write to Support.");
    const address = b.casa ? null : `${calle}, ${zip}`;
    await c.query(`update businesses set address = $2, works_from_home = works_from_home or $5::boolean, geo = st_setsrid(st_point($3::float8, $4::float8), 4326)::geography, admin_edits = admin_edits - 'address', updated_at = now() where id = $1`,
      [negocio, address, u.lng, u.lat, b.casa]);
    // 0782 · Su estado: el de la dirección que ubicó el servidor (también el del taller a domicilio, que no guarda la dirección). Decide su impuesto y sus permisos. Si la calle no está
    // en el mapa (solo el código postal, con el pin), queda el que tenía: un código postal escrito no lo cambia.
    const estado = u.hallada ? u.estado : b.estado;
    await c.query(`update businesses set state = $2::text where id = $1`, [negocio, estado]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'negocio.direccion', 'business', $2, $3, $4::jsonb, $5::jsonb)`,
      [acc.yo.id, negocio, b.city_id, JSON.stringify({ address: b.address, estado: b.estado, lat: b.lat, lng: b.lng }), JSON.stringify({ address, estado, lat: u.lat, lng: u.lng, calidad: u.calidad })]);
    return { ok: true } as const;
  });
}
