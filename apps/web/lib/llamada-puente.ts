import "server-only";
import { descifrar } from "./cifrado";
import { db } from "./db";
import { destinoEEUU } from "./destino-eeuu";

/* 9w-6 · A quién puentear la llamada con número oculto (lib/llamada.ts, al entrar una llamada con su intento vivo). EL ÚNICO lugar donde se abre el
   teléfono de la otra persona de un Envío o un Mandao para la llamada, y solo para la orden de puentear: no se devuelve a nadie, no se anota, no va a un
   registro. La base (llamada_destino) lo da solo para una llamada YA tomada (bridging): el de una persona con cuenta (verificado) o el público del
   negocio tal cual, el de la otra persona cifrado. Desde S-11 (el botón), llamada_destino_tramo y llamada_destino_pedido (0461) dan el mismo teléfono SIN exigir una llamada ya tomada, y solo alimentan un sí o no (destinoEEUU) para el botón y para dejar un intento: ninguna función de este archivo devuelve un número más que numeroParaPuentear, para la orden de puentear. Un número que no es de EE. UU. continental no se marca (nunca se cae a otro): sin número, «sin_numero»;
   fuera de la lista, «destino» (y la llamada queda fallida con ese motivo). */

/* La LISTA BLANCA de EE. UU. continental vive en lib/destino-eeuu.ts (sin importaciones: la usan también la orden de voz y el SMS). */
export { destinoEEUU };

export type Destino = { a: string } | { motivo: "sin_numero" | "destino" };
export async function numeroParaPuentear(callId: string): Promise<Destino> {
  if (!/^\d{1,18}$/.test(String(callId))) return { motivo: "sin_numero" };
  const r = (await db().query<{ tel: string | null; enc: Buffer | null }>(`select tel, enc from llamada_destino($1::bigint)`, [callId])).rows[0];
  const t = r?.tel ?? descifrar(r?.enc);
  if (!t || !/^\+1\d{10}$/.test(t)) return { motivo: "sin_numero" };
  return destinoEEUU(t) ? { a: t } : { motivo: "destino" };
}

/* Seguridad · S-11 (el botón «Llamar») · ¿El destino de la otra parte es un destino de EE. UU. validado? Es lo que el servidor mira ANTES de dibujar «Llamar»
   (lib/llamada.ts) y antes de dejar un intento: la misma lista que la orden de puentear (destinoEEUU). Solo contesta sí o no: el número no sale de aquí. Una
   consulta por pantalla (los tramos o pedidos de una vez), nunca una por fila. La otra persona del envío se abre aquí y en ningún otro archivo. */
const esId = (x: unknown) => /^\d{1,18}$/.test(String(x));
/* De estos papeles de un tramo, los que tienen un destino válido (en el mismo orden). */
export async function destinosDelTramo(legId: string, roles: string[]): Promise<string[]> {
  if (!esId(legId) || !roles.length) return [];
  const r = (await db().query<{ a: string; tel: string | null; enc: Buffer | null }>(
    `select x.a, d.tel, d.enc from unnest($2::text[]) as x(a) cross join lateral llamada_destino_tramo($1::bigint, x.a) as d`, [legId, roles])).rows;
  return roles.filter((a) => r.some((x) => x.a === a && destinoEEUU(x.tel ?? descifrar(x.enc))));
}
/* ¿La otra parte de un pedido (su repartidor o su cliente) tiene un destino válido? */
export async function destinoDelPedido(orderId: string, role: string): Promise<boolean> {
  if (!esId(orderId)) return false;
  return destinoEEUU((await db().query<{ t: string | null }>(`select llamada_destino_pedido($1::bigint, $2) as t`, [orderId, role])).rows[0]?.t);
}
/* De estos números de pedido, los que tienen un destino válido para ese papel (una consulta). */
export async function pedidosConDestino(numeros: string[], role: string): Promise<string[]> {
  if (!numeros.length) return [];
  const r = (await db().query<{ n: string; t: string | null }>(`select o.number as n, llamada_destino_pedido(o.id, $2) as t from operations o where o.number = any($1::text[])`, [numeros, role])).rows;
  return r.filter((x) => destinoEEUU(x.t)).map((x) => x.n);
}
/* De estos tramos, los que tienen un destino válido para ese papel (una consulta). */
export async function tramosConDestino(legIds: string[], role: string): Promise<string[]> {
  const ids = legIds.filter(esId);
  if (!ids.length) return [];
  const r = (await db().query<{ id: string; tel: string | null; enc: Buffer | null }>(
    `select l.id::text as id, d.tel, d.enc from delivery_legs l cross join lateral llamada_destino_tramo(l.id, $2) as d where l.id = any($1::bigint[])`, [ids, role])).rows;
  return ids.filter((id) => r.some((x) => x.id === id && destinoEEUU(x.tel ?? descifrar(x.enc))));
}
