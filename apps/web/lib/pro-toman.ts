import "server-only";
import { tomanSP } from "./citas-salud";
import { db } from "./db";

/* PR-2a · Quién toma cada servicio de Profesionales, para la ficha y el aviso del panel: la regla del motor (citas-salud › quienToma) y el mismo tope del mes que aplica al pedir
   (citas-pro). null = no hay citas que ofrecer. */
export async function tomanPro(negocio: string): Promise<((who: string[]) => string[]) | null> {
  const t = await tomanSP(negocio, "NEG-PRO");
  if (!t) return null;
  if (t.plan !== "pro") {
    const r = (await db().query<{ lleno: boolean }>(`select count(*) >= cfg_int('free_ops_cap') as lleno from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2`, [negocio, t.mes])).rows[0];
    if (r?.lleno) return null;
  }
  return t.de;
}
