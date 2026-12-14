import "server-only";
import { descifrar } from "./cifrado";
import { db } from "./db";
import { destinoEEUU } from "./destino-eeuu";

/* 9w-6 · A quién puentear la llamada con número oculto (lib/llamada.ts, al entrar una llamada con su intento vivo). EL ÚNICO lugar donde se abre el
   teléfono de la otra persona de un Envío o un Mandao para la llamada, y solo para la orden de puentear: no se devuelve a nadie, no se anota, no va a un
   registro. La base (llamada_destino) lo da solo para una llamada YA tomada (bridging): el de una persona con cuenta (verificado) o el público del
   negocio tal cual, el de la otra persona cifrado. Un número que no es de EE. UU. continental no se marca (nunca se cae a otro): sin número, «sin_numero»;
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
