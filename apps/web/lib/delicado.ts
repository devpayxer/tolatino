import "server-only";
import { db } from "./db";

/* Seguridad · S-36 · Lo que cambia en un negocio delicado. Lo dice la base (0805) con dos datos aparte: si la solicitud es delicada
   (negocio_delicado) y si El Compa puede leer los mensajes (negocio_compa_lee); aquí no hay ninguna lista. Dos reglas, cada una en un solo sitio:
   - compaSinMensajes(): donde El Compa no puede leer, El Compa no lee, no contesta y no sugiere en sus Mensajes (chat, WhatsApp y SMS). Lo preguntan conversacion.ts y respuesta-auto.ts.
   - avisoDe(): qué plantilla lleva un aviso que nombra a un negocio, a un cliente o un texto (AVISOS_DELICADOS). Doctores e Iglesias: la neutra, sin ningún dato y privada en la pantalla
     bloqueada. Profesionales y los demás delicados: el nombre del negocio, nunca el texto. El resto: la de siempre, sin tocarla. La usan avisar() y avisarMuchos() con `deNegocio`.
   Ante la duda (la base no contesta, el negocio no aparece, quien avisa no dijo de cuál es), lo más reservado. Guardián delicadoReservado; al revés: alrevesDelicadoReservado. */
type Bi = { es: string; en: string };

export async function compaSinMensajes(negocio: string): Promise<boolean> {
  try { return (await db().query<{ v: boolean }>(`select negocio_compa_lee($1) as v`, [negocio])).rows[0]?.v !== true; } catch { return true; }
}
/* Por qué está apagado (el panel y las acciones dicen lo mismo). */
export const SIN_COMPA: Bi = {
  es: "En tu tipo de negocio El Compa no lee ni contesta mensajes: lo que te escriben es confidencial. Contestas tú o tu equipo, y tu respuesta fuera de horario sigue igual.",
  en: "For your type of business, El Compa does not read or answer messages: what people write to you is confidential. You or your team reply, and your closed-hours reply stays the same.",
};

/* Aviso de siempre → [Doctores e Iglesias, los demás delicados]. Un aviso nuevo de esta clase se agrega aquí. */
export const AVISOS_DELICADOS: Record<string, readonly [neutro: string, sinTexto: string]> = {
  msg_user: ["sal_msg", "del_msg"],
  biz_msg: ["biz_sal_msg", "biz_del_msg"],
  compa_te_paso: ["biz_sal_compa", "biz_del_compa"],
  nov_seguidores: ["sal_novedad", "del_novedad"],
  nov_oferta_seguidores: ["sal_oferta", "del_oferta"],
  hoy_guardado: ["sal_hoy", "del_hoy"],
  busqueda_hay: ["sal_busqueda", "del_busqueda"],
  rec_publico: ["sal_recomendado", "rec_publico"],   // solo lleva el nombre del negocio
};
export async function avisoDe(tpl: string, negocio: string | null | undefined): Promise<string> {
  const p = Object.hasOwn(AVISOS_DELICADOS, tpl) ? AVISOS_DELICADOS[tpl]! : null;
  if (!p) return tpl;
  const b = negocio ? (await db().query<{ cat: string; delicado: boolean }>(`select category_id as cat, negocio_delicado(id) as delicado from businesses where id = $1`, [negocio]).catch(() => null))?.rows[0] : null;
  if (!b || b.cat === "NEG-SALUD" || b.cat === "NEG-FE") return p[0];
  return b.cat === "NEG-PRO" || b.delicado !== false ? p[1] : tpl;
}
