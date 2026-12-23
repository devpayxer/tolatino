import "server-only";
import type { Pool, PoolClient } from "pg";
import { permisoNombre } from "./permisos-negocio";
import { ESTADOS } from "./estados";
import { ESTADO_DIR } from "./estado-cliente";
import type { Bi } from "./transporte-comun";

/* Seguridad · S-37 · El permiso de un servicio de Transporte. Lo decide la base (viaje_permiso, 0870) por lo que vende, de dónde sale, a dónde va y la fecha del viaje; aquí solo se
   reúnen esos datos, siempre de lo guardado o de la dirección del servidor. Lo usan publicar, la ficha, reservar, proponer otra hora y el precio cerrado. Guardián permisoDelViaje. */
type Q = Pool | PoolClient;
export type PermisoViaje = "ok" | "review" | "no";
/* Un estado que no se pudo saber: cuenta como otro estado, nunca como el del negocio. */
const DESCONOCIDO = "ZZ";

/* El estado de un destino escrito («123 Broadway, New York, NY 10032»): su código postal o su sigla al final; con código postal que no se conoce, desconocido; sin nada, null. */
async function estadoEscrito(c: Q, t: string | null | undefined): Promise<string | null> {
  const x = String(t ?? "").trim(), zip = /(\d{5})(?:-\d{4})?$/.exec(x)?.[1] ?? null, sigla = /(?:^|[\s,])([A-Za-z]{2})[\s,]*(?:\d{5}(?:-\d{4})?)?$/.exec(x)?.[1]?.toUpperCase() ?? "";
  const deZip = zip ? (await c.query<{ s: string | null }>(`select estado_de_zip($1) as s`, [zip])).rows[0]?.s ?? null : null;
  return deZip ?? (ESTADOS[sigla] ? sigla : zip ? DESCONOCIDO : null);
}

/* `cuando` = día y minutos en la hora de la ciudad del negocio. `recogida` = la dirección guardada del cliente; `destino` = lo que escribió (mudanza). */
export async function permisoViaje(c: Q, item: string, v: { ymd: string; m: number; recogida?: string | null; destino?: string | null }): Promise<PermisoViaje> {
  const de = v.recogida ? (await c.query<{ s: string | null }>(`select ${ESTADO_DIR("a")} as s from user_addresses a where a.id = $1::uuid`, [v.recogida])).rows[0]?.s ?? DESCONOCIDO : null;
  const a = v.destino ? await estadoEscrito(c, v.destino) : null;
  return (await c.query<{ p: PermisoViaje }>(
    `select viaje_permiso(i.id, ($2::date + make_interval(mins => $3::int)) at time zone ci.timezone, $4, $5) as p
       from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id where i.id = $1::bigint`, [item, v.ymd, v.m, de, a])).rows[0]?.p ?? "no";
}
export const sinPermiso = (p: PermisoViaje, negocio: string): Bi => p === "review"
  ? { es: `La licencia de ${negocio} está en revisión: por ahora se reserva llamando.`, en: `${negocio}'s license is under review: book by phone for now.` }
  : { es: `${negocio} no tiene en To’Latino la licencia que pide este viaje para esa fecha: llama al negocio.`, en: `${negocio} does not have on To’Latino the license this trip needs for that date: call the business.` };

/* Para el dueño: lo que le falta a su servicio, en claro (null = nada). Un servicio sin regla para su ruta no se vende. */
export async function faltaPermiso(c: Q, item: string): Promise<{ p: PermisoViaje; msg: Bi } | null> {
  const r = (await c.query<{ p: PermisoViaje; faltan: string[]; st: string | null }>(
    `select viaje_permiso(i.id) as p, array(select k from viaje_clases(i.id) k where not permiso_vigente(i.business_id, k) order by k) as faltan, i.svc_attrs->>'st' as st from items i where i.id = $1::bigint`, [item])).rows[0];
  if (!r || r.p === "ok") return null;
  if (!r.st) return { p: r.p, msg: { es: "Marca a dónde va: en tu estado, a otro estado o a otro país.", en: "Mark where it goes: within your state, to another state or to another country." } };
  if (r.faltan.includes("sin_regla")) return { p: "no", msg: { es: "Este servicio todavía no se puede vender en esa ruta.", en: "This service can’t be sold on that route yet." } };
  const n = r.faltan.map(permisoNombre), es = n.map((x) => x.es).join(" · "), en = n.map((x) => x.en).join(" · ");
  return { p: r.p, msg: r.p === "review" ? { es: `En revisión: ${es}. Mientras tanto se reserva llamando.`, en: `Under review: ${en}. Until then it is booked by phone.` }
    : { es: `Para venderlo hace falta: ${es || "tu licencia"}. Súbela en Tus licencias; mientras tanto, guárdalo sin mostrar.`, en: `To sell it you need: ${en || "your license"}. Add it in Your licenses; until then, save it hidden.` } };
}
