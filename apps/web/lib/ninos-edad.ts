import "server-only";
import type { Pool, PoolClient } from "pg";
import type { Bi } from "./inscripciones-comun";
import { cabeEnEdades, edadTexto } from "./ninos-comun";

/* 23 dic (Ni-1, S3) · ¿Ese cupo o ese programa es para la edad de este niño? Con el grado en vez de la edad se comprueba igual (EDAD_GRADO). Corre dentro de la
   transacción de quien inscribe, no escribe nada y devuelve null o el «no» ya escrito. Sin cupo por edad se mira lo que el lugar dijo que atiende; si no lo ha
   dicho, no hay contra qué comparar. */
export async function edadNoCabe(c: Pool | PoolClient, negocio: string, nino: { edad: number | null; grado: string | null }, banda: { min: number; max: number; label: Bi } | null): Promise<Bi | null> {
  if (banda) return cabeEnEdades(nino, [banda.min, banda.max]) ? null : { es: `Ese cupo es para ${banda.label.es}: elige el de la edad de tu niño.`, en: `That opening is for ${banda.label.en}: pick the one for your child's age.` };
  const x = (await c.query<{ e: [number, number] | null }>(
    `select case when s.age_min is not null and s.age_max is not null then array[s.age_min, s.age_max]
                 when jsonb_typeof(b.category_attrs->'edad') = 'array' then array[(b.category_attrs->'edad'->>0)::int, (b.category_attrs->'edad'->>1)::int] end as e
       from businesses b left join insc_settings s on s.business_id = b.id where b.id = $1 and b.category_id = 'NEG-NINOS'`, [negocio])).rows[0];
  if (!x?.e || x.e[0] == null || x.e[1] == null || cabeEnEdades(nino, x.e)) return null;
  return { es: `Este lugar atiende de ${edadTexto(x.e, true)}: llámalo si tienes dudas.`, en: `This place serves ${edadTexto(x.e, false)}: call if you have questions.` };
}
