import "server-only";
import { descifrar } from "./cifrado";
import { db } from "./db";

/* 9w-6 · A quién puentear la llamada con número oculto (lib/llamada.ts, al entrar una llamada con su intento vivo). EL ÚNICO lugar donde se abre el
   teléfono de la otra persona de un Envío o un Mandao para la llamada, y solo para la orden de puentear: no se devuelve a nadie, no se anota, no va a un
   registro. La base (llamada_destino) lo da solo para una llamada YA tomada (bridging): el de una persona con cuenta o el público del negocio tal cual, el
   de la otra persona cifrado. Un número que no es de EE. UU. no se marca (nunca se cae a otro). */
export async function numeroParaPuentear(callId: string): Promise<string | null> {
  if (!/^\d{1,18}$/.test(String(callId))) return null;
  const r = (await db().query<{ tel: string | null; enc: Buffer | null }>(`select tel, enc from llamada_destino($1::bigint)`, [callId])).rows[0];
  const t = r?.tel ?? descifrar(r?.enc);
  return t && /^\+1\d{10}$/.test(t) ? t : null;
}
