import "server-only";
import type { Pool, PoolClient } from "pg";
import { rubroInsc, type KindInsc } from "./inscripciones-comun";
import { kindDepDe } from "./deporte-comun";
import { kindNinosDe } from "./ninos-comun";
import { cierreInsc, type Cierre, type DatosPuerta } from "./puerta-insc-comun";
import { TIPO_SQL } from "./tipo-negocio";

/* 23 dic (Niños y Deporte) · Lo que la regla necesita saber del negocio, leído dentro de la transacción de quien pregunta. Se llama en cada paso que mete a
   alguien (inscribirse, anotarse en la espera, ofrecer un cupo, confirmar, proponer y aceptar otro grupo): guardián puertaInsc.
   La licencia se lee igual que en licenciaCuidado (lib/ninos.ts): vigente y, mientras no tenga su fecha, sin haber pasado la de su próxima revisión (S-36). */
export async function datosPuerta(negocio: string, c: Pool | PoolClient): Promise<DatosPuerta | null> {
  const x = (await c.query<{ cat: string; tipo: string | null; ov: string | null; hasta: string | null; hoy: string; lic: boolean; bandas: number }>(
    `select b.category_id as cat, ${TIPO_SQL()} as tipo, s.kind_override as ov, s.league_until::text as hasta, (now() at time zone ci.timezone)::date::text as hoy,
            exists (select 1 from licenses l where l.business_id = b.id and l.kind = 'pa_dhs_childcare' and l.status = 'valid' and licencia_vale(l.id) and coalesce(coalesce(l.expires_on, l.next_review) >= hoy_en_ciudad(b.city_id), true)) as lic,
            (select count(*)::int from care_openings o where o.business_id = b.id and o.removed_at is null) as bandas
       from businesses b join cities ci on ci.id = b.city_id left join insc_settings s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!x) return null;
  const rubro = rubroInsc(x.cat);
  return { rubro, kn: rubro === "ninos" ? kindNinosDe(x.tipo, x.ov) : null, licencia: x.lic, kd: rubro === "dep" ? kindDepDe(x.tipo, x.ov) : null, hasta: x.hasta, hoy: x.hoy, bandas: x.bandas };
}
export async function puertaInsc(negocio: string, svc: { id: string; k: KindInsc }, c: Pool | PoolClient): Promise<Cierre | null> {
  const d = await datosPuerta(negocio, c);
  if (!d) return null;
  const g = (await c.query(`select 1 from class_groups where item_id = $1::bigint and business_id = $2 and status = 'open' and (ends_on is null or ends_on >= $3::date) limit 1`, [svc.id, negocio, d.hoy])).rowCount! > 0;
  return cierreInsc(d, svc.k, g);
}
