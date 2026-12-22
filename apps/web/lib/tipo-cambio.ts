import "server-only";
import type { PoolClient } from "pg";
import { FORZADO_OV_SQL, TIPO_SQL } from "./tipo-negocio";
/* 22 dic (catálogo abierto, hallazgos C y D) · Un cambio del Catálogo que puede cambiar el tipo de negocio de muchos negocios a la vez. `aplicar` hace el
   cambio; aquí se compara, dentro de la MISMA transacción, el tipo de cada negocio activo antes y después (tipo_negocio, 0520). El que tiene su tipo
   forzado no cambia. `de`: los negocios que tienen la subcategoría, o los de su fusión viva (al separar: recuperan la suya).
   · A los que cambian se les borra la marca del día de su herramienta (derived_on; en Noche, derived_night). Es la cola que YA existe para los derivados:
     el barrido de cada minuto (barrerNoche, barrerInm, barrerFe, barrerEdu, barrerNinos, barrerDeporte, barrerAutos) toma primero los que no la tienen, de
     200 a 500 por vuelta, y rehace su tarjeta y sus filtros fuera de esta transacción. Si se corta, la marca sigue vacía y la vuelta siguiente sigue ahí.
   · Un negocio sin fila en su herramienta no tiene derivados que rehacer (recalcularFiltros* no hace nada sin ella). Transporte y Profesionales no tienen
     marca porque sus filtros no salen del tipo (recalcularFiltrosTrans y recalcularFiltrosSP leen sus servicios y sus ajustes): no hay nada que rehacer.
   · Los ids van agrupados por tipo (una fila por tipo, no una por negocio) y la marca es una sola orden por tipo: sirve con cientos de miles. */
const MARCAR = `n as (update noche_settings s set derived_night = null from x where s.business_id = x.id and s.derived_night is not null returning 1),
            i as (update inm_settings s set derived_on = null from x where s.business_id = x.id and s.derived_on is not null returning 1),
            f as (update fe_settings s set derived_on = null from x where s.business_id = x.id and s.derived_on is not null returning 1),
            e as (update insc_settings s set derived_on = null from x where s.business_id = x.id and s.derived_on is not null returning 1),
            d as (update dealer_settings s set derived_on = null from x where s.business_id = x.id and s.derived_on is not null returning 1)`;
/* Lo mismo para un solo negocio al que le cambian sus subcategorías o su categoría (ficha 360 del Super Admin): su tipo puede cambiar. */
export const marcarDerivados = (c: Pick<PoolClient, "query">, negocio: string) => c.query(`with x as materialized (select $1::text as id), ${MARCAR} select 1`, [negocio]);

export async function cambioDeTipo<T>(c: PoolClient, sub: string, de: "negocios" | "fusion", aplicar: () => Promise<T>): Promise<{ r: T; cambian: number; con: number }> {
  const antes = (await c.query<{ tipo: string | null; ids: string[] }>(
    `select z.tipo, array_agg(z.id) as ids from (
       select b.id, ${TIPO_SQL()} as tipo from businesses b
        where b.status = 'active' and exists (select 1 from catalog_business_types t where t.category_id = b.category_id)
          and ${de === "negocios" ? "b.subcategory_ids @> array[$1]::text[]" : "b.id = any(array(select unnest(m.business_ids) from subcategory_merges m where m.from_id = $1 and m.undone_at is null))"}) z
      group by z.tipo`, [sub])).rows;
  const r = await aplicar();
  let cambian = 0, con = 0;
  for (const g of antes) {
    con += g.ids.length;
    cambian += (await c.query<{ n: number }>(
      `with x as materialized (select b.id from businesses b where b.id = any($1::text[]) and ${TIPO_SQL()} is distinct from $2 and (${FORZADO_OV_SQL}) is null),
            ${MARCAR}
       select count(*)::int as n from x`, [g.ids, g.tipo])).rows[0]!.n;
  }
  return { r, cambian, con };
}
