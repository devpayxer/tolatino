import "server-only";
import type { Pool, PoolClient } from "pg";
import { permisoNombre } from "./permisos-negocio";
import { ESTADOS } from "./estados";
import { ESTADO_DIR } from "./estado-cliente";
import type { Bi } from "./transporte-comun";

/* Seguridad · S-37 · El permiso de un servicio de Transporte. Lo decide la base (viaje_permiso, 0870) por lo que vende, de dónde sale, a dónde va y la fecha del viaje; aquí solo se
   reúnen esos datos, siempre de lo guardado o de la dirección del servidor. Lo usan publicar, la ficha, reservar, confirmar, la otra hora y el precio cerrado. Guardián permisoDelViaje. */
type Q = Pool | PoolClient;
export type PermisoViaje = "ok" | "llama" | "review" | "no";
/* Un estado que no se pudo saber: se piden todos los permisos, nunca solo el de su estado (viaje_clases). */
const DESCONOCIDO = "ZZ";

/* El estado de un destino escrito («123 Broadway, New York, NY 10032», «120 Alter St, Hazleton, PA · 2.º piso»): su código postal (el último, nunca el número de la calle) o, sin él, la última
   sigla o nombre de estado. Con los dos, tienen que coincidir. null = no se reconoce. */
const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const NOMBRES = Object.entries(ESTADOS).flatMap(([k, n]) => [...new Set([plano(n.es), plano(n.en)])].map((x) => [k, new RegExp(`,\\s*${x}(?![a-z])`, "g")] as const));
export async function estadoEscrito(c: Q, t: string | null | undefined): Promise<string | null> {
  const x = String(t ?? "").trim(); let sitio = -1, est: string | null = null;
  const pon = (k: string, en: number) => { if (en > sitio) { sitio = en; est = k; } };
  for (const m of x.matchAll(/([\s,])([A-Z]{2}|(?<=,\s*)[A-Za-z]{2})(?=\s*(?:\d{5}\b|[,.;·(\-#]|USA\b|EE|$))/g)) { const k = m[2]!.toUpperCase(); if (ESTADOS[k]) pon(k, m.index); }
  for (const [k, r] of NOMBRES) for (const m of plano(x).matchAll(r)) pon(k, m.index);
  const zip = [...x.matchAll(/(?<=\S\s*[\s,])\d{5}(?=-\d{4}\b|\b)/g)].at(-1)?.[0];
  if (!zip) return est;
  const z = (await c.query<{ s: string | null }>(`select estado_de_zip($1) as s`, [zip])).rows[0]?.s ?? null;
  return z && (!est || est === z) ? z : null;
}

/* `cuando` = día y minutos en la hora de la ciudad del negocio. `recogida` = la dirección guardada del cliente; `destino` = lo que escribió (mudanza). */
export async function permisoViaje(c: Q, item: string, v: { ymd: string; m: number; recogida?: string | null; destino?: string | null }): Promise<PermisoViaje> {
  const de = v.recogida ? (await c.query<{ s: string | null }>(`select ${ESTADO_DIR("a")} as s from user_addresses a where a.id = $1::uuid`, [v.recogida])).rows[0]?.s ?? DESCONOCIDO : null;
  const a = v.destino ? (await estadoEscrito(c, v.destino)) ?? DESCONOCIDO : null;
  return (await c.query<{ p: PermisoViaje }>(
    `select viaje_permiso(i.id, ($2::date + make_interval(mins => $3::int)) at time zone ci.timezone, $4, $5) as p
       from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id where i.id = $1::bigint`, [item, v.ymd, v.m, de, a])).rows[0]?.p ?? "no";
}
/* Seguridad · S-46 · El servicio de un viaje ya pedido sigue a la vista (el equipo no lo ocultó). Se llama ANTES de bloquear el viaje (y, si tiene salida, con candadoViaje puesto); la fila queda
   tomada hasta el final: quien lo oculta en ese instante espera, o ya se ve oculto aquí. Lo que ya estaba confirmado se cumple: no pasa por aquí. */
export async function articuloALaVista(c: Q, numero: string): Promise<boolean> {
  return (await c.query<{ s: string }>(`select i.status as s from items i where i.id = (select (o.details->>'svcId')::bigint from operations o where o.number = $1 and o.kind = 'trip' and o.details->>'svcId' ~ '^[0-9]{1,18}$') for share`, [numero])).rows[0]?.s === "live";
}
export const sinPermiso = (p: PermisoViaje, negocio: string): Bi => p === "llama" ? { es: `Ese servicio de ${negocio} se pide llamando.`, en: `Call ${negocio} to request that service.` } : p === "review"
  ? { es: `La licencia de ${negocio} está en revisión: por ahora se reserva llamando.`, en: `${negocio}'s license is under review: book by phone for now.` }
  : { es: `${negocio} no tiene en To’Latino la licencia que pide este viaje para esa fecha: llama al negocio.`, en: `${negocio} does not have on To’Latino the license this trip needs for that date: call the business.` };

/* Para el dueño: lo que le falta a su servicio, en claro (null = nada). Un servicio sin regla para su ruta no se vende. */
export async function faltaPermiso(c: Q, item: string): Promise<{ p: PermisoViaje; msg: Bi } | null> {
  const r = (await c.query<{ p: PermisoViaje; faltan: string[]; st: string | null; revisar: boolean }>(
    `select viaje_permiso(i.id) as p, array(select k from viaje_clases(i.id) k where not permiso_vigente(i.business_id, k) order by k) as faltan, i.svc_attrs->>'st' as st, viaje_por_revisar(i.id) as revisar from items i where i.id = $1::bigint`, [item])).rows[0];
  if (!r || r.p === "ok") return null;
  if (!r.st) return { p: r.p, msg: { es: "Marca a dónde va: en tu estado, a otro estado o a otro país.", en: "Mark where it goes: within your state, to another state or to another country." } };
  if (r.faltan.includes("sin_regla")) return { p: "no", msg: { es: "Este servicio todavía no se puede vender en esa ruta.", en: "This service can’t be sold on that route yet." } };
  if (r.p === "llama") return { p: r.p, msg: { es: "Este servicio se muestra en tu página y se pide llamando.", en: "This service shows on your page and is requested by phone." } };
  const n = r.faltan.filter((k) => k !== "por_telefono").map(permisoNombre), es = n.map((x) => x.es).join(" · "), en = n.map((x) => x.en).join(" · ");
  // Seguridad · S-56 · Cambió de tipo y el de ahora pide menos: vale cuando el equipo lo revisa.
  if (r.revisar && r.p === "no") return { p: "no", msg: { es: `Este servicio cambió de tipo y antes pedía: ${es || "un permiso"}. Escríbenos desde Ayuda y lo revisamos, o sube esa licencia en Tus licencias. Mientras tanto, guárdalo sin mostrar.`, en: `This service changed type and used to need: ${en || "a permit"}. Write to us from Help and we’ll review it, or add that license in Your licenses. Until then, save it hidden.` } };
  return { p: r.p, msg: r.p === "review" ? { es: `En revisión: ${es}. Mientras tanto se reserva llamando.`, en: `Under review: ${en}. Until then it is booked by phone.` }
    : { es: `Para venderlo hace falta: ${es || "tu licencia"}. Súbela en Tus licencias; mientras tanto, guárdalo sin mostrar.`, en: `To sell it you need: ${en || "your license"}. Add it in Your licenses; until then, save it hidden.` } };
}
