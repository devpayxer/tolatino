import "server-only";
import type { Pool, PoolClient } from "pg";
import { PERSONA_RECIBE } from "./visible-publico";

/* ¿Hay alguien que reciba citas en este negocio? Es la regla de quién atiende del calendario: activo, en la página, sin ocultar por
   To'Latino y con «recibe citas». En Doctores y Profesionales, además, con licencia verificada si el negocio tiene alguna persona con
   ella (lib/citas-salud.ts). Sin nadie no hay ni un día libre: la ficha no ofrece reservar, ofrece llamar. */
type Q = Pick<Pool | PoolClient, "query">;
const CON_LICENCIA = `b.category_id in ('NEG-SALUD', 'NEG-PRO') and exists (select 1 from licenses l where l.business_id = b.id and l.member_id is not null and licencia_vale(l.id))`;

export async function alguienRecibe(c: Q, negocio: string): Promise<boolean> {
  return (await c.query<{ si: boolean }>(
    `select exists (select 1 from business_members m join businesses b on b.id = m.business_id
       where m.business_id = $1 and ${PERSONA_RECIBE("m")}
         and (not (${CON_LICENCIA}) or exists (select 1 from licenses l where l.business_id = b.id and l.member_id = m.id and licencia_vale(l.id)))) as si`, [negocio])).rows[0]?.si === true;
}

/* Para el panel: qué le falta al negocio para que su página deje reservar. null = nada (o su categoría no lleva citas, o las tiene apagadas).
   «nadie»: ninguna persona recibe citas. «licencia»: quien las recibe no tiene una licencia verificada. */
export type FaltaRecibir = "nadie" | "licencia" | null;
export async function faltaParaRecibir(c: Q, negocio: string): Promise<FaltaRecibir> {
  const r = (await c.query<{ lleva: boolean; alguno: boolean }>(
    `select b.category_id in ('NEG-AUTO', 'NEG-HOGAR', 'NEG-BELL', 'NEG-SALUD', 'NEG-PRO') and coalesce('citas' = any(b.modules_on), false) as lleva,
            exists (select 1 from business_members m where m.business_id = b.id and ${PERSONA_RECIBE("m")}) as alguno
       from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!r?.lleva || (await alguienRecibe(c, negocio))) return null;
  return r.alguno ? "licencia" : "nadie";
}
