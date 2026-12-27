import "server-only";
import type { Pool, PoolClient } from "pg";
import { ALGUIEN_LO_HACE, PERSONA_RECIBE, SERVICIO_BELLEZA, SERVICIO_VIVO } from "./visible-publico";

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

/* 25 dic · Para el panel: los servicios que dejaron de ofrecerse porque nadie que reciba citas los hace (quien estaba marcado salió del equipo o dejó de
   recibirlas). Es la regla de cada página: en Belleza y Tiendas, ALGUIEN_LO_HACE; en Profesionales, la de su motor (tomanSP). En Doctores lo toma otra persona, y en
   Auto y Hogar no se marca a nadie. Sin nadie que reciba citas, [] : eso lo dice faltaParaRecibir. */
export type SinQuien = { id: string; name: { es: string; en: string } };
export async function serviciosSinQuien(c: Q, negocio: string, cat: string): Promise<SinQuien[]> {
  if (cat === "NEG-BELL" || cat === "NEG-TIENDA") return (await c.query<SinQuien>(
    `select i.id::text, i.name from items i join businesses b on b.id = i.business_id
      where i.business_id = $1 and ('citas' = any(b.modules_on) or b.category_id = 'NEG-BELL') and not coalesce(b.modules_off ? 'svc', false) and ${SERVICIO_BELLEZA("i")} and not i.is_extra
        and not ${ALGUIEN_LO_HACE("i")} and exists (select 1 from business_members m where m.business_id = b.id and ${PERSONA_RECIBE("m")})
      order by i.sort, i.id`, [negocio])).rows;
  if (cat !== "NEG-PRO" || !(await alguienRecibe(c, negocio))) return [];
  const toman = await (await import("./citas-salud")).tomanSP(negocio, "NEG-PRO");
  if (!toman) return [];
  return (await c.query<SinQuien & { who: string[] }>(
    `select i.id::text, i.name, coalesce((select array_agg(s.member_id::text) from staff_services s where s.item_id = i.id), '{}') as who
       from items i where i.business_id = $1 and ${SERVICIO_VIVO("i")} and coalesce(i.svc_kind, '') <> 'walk' order by i.sort, i.id`, [negocio])).rows
    .filter((s) => !toman(s.id, s.who).length).map(({ id, name }) => ({ id, name }));
}
