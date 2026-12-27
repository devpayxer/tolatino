/* Seguridad · S-97 · Las categorías con aviso neutro: el aviso de un mensaje dice solo «Tienes un mensaje en To'Latino». Para sumar una, una línea en NEUTRAS.
   Lo aplica avisar() (lib/avisos.ts), que recibe de qué negocio es la conversación; sin saberlo, o si la base falla, también sale el neutro. Guardián avisoNeutro. */
import { db } from "./db";

export const NEUTRAS: readonly string[] = [
  "NEG-SALUD",
];
/* Los avisos de un mensaje con un negocio y el neutro que les toca. */
const NEUTRO: Record<string, { tpl: string; sinSms?: boolean }> = {
  msg_user: { tpl: "msg_user_neutro" },
  biz_msg: { tpl: "biz_msg_neutro" },
  compa_te_paso: { tpl: "biz_msg_neutro", sinSms: true }, // el suyo tampoco lleva SMS
};
export async function neutroDe(tpl: string, negocio: string | null | undefined): Promise<{ tpl: string; sinSms?: boolean } | null> {
  const n = NEUTRO[tpl];
  if (!n) return null;
  if (!negocio) return n;
  const cat = await db().query<{ c: string }>(`select category_id as c from businesses where id = $1`, [negocio]).then((r) => r.rows[0]?.c, () => undefined);
  return !cat || NEUTRAS.includes(cat) ? n : null;
}
