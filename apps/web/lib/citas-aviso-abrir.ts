import "server-only";
import { avisarNegocio } from "./avisos";
import { db } from "./db";
import { LIMITE_SQL, venceTxt } from "./plazo-negocio";
import type { Limite } from "./plazo-txt";

/* 23 dic (Hogar H-1b, regla 8) · Al empezar a contar el plazo (answer_from: la apertura, nunca antes de las 7:00), UN aviso al negocio con lo que tiene por contestar de lo que le
   pidieron mientras no contaba. Llave: negocio + ese instante (notif_once): no se repite al volver de comer ni en cada vuelta del barrido. Doctores, neutro y sin vista previa. */
export async function avisarAlAbrir(): Promise<number> {
  const R = (await db().query<{ biz: string; salud: boolean; n: number; k: string; vence: Limite }>(
    `with x as (
       select o.business_id as biz, o.answer_from as abre, coalesce(c.timezone, 'America/New_York') as tz, bool_or(coalesce(o.details->>'rubro', '') = 'salud') as salud,
              count(*)::int as n, min(o.respond_by) as vence
         from operations o left join cities c on c.id = o.city_id
        where o.kind = 'appointment' and o.status = 'pending' and coalesce(o.status_detail, '') <> 'seg' and o.respond_by > now()
          and o.answer_from <= now() and o.answer_from > now() - interval '24 hours' and o.answer_from > o.sent_at + interval '1 minute'
        group by 1, 2, 3)
     select biz, salud, n, floor(extract(epoch from abre))::bigint::text as k, ${LIMITE_SQL("vence", "tz")} as vence from x
      where not exists (select 1 from business_members m join notif_once a on a.key = 'biz_cita_abrir:' || x.biz || ':' || floor(extract(epoch from x.abre))::bigint || ':' || m.user_id::text
                         where m.business_id = x.biz and m.kind = 'owner' and m.status = 'active')
      order by abre limit 500`)).rows;
  let hechos = 0;
  for (const x of R) {
    const cuantas = x.salud ? { es: `${x.n} ${x.n === 1 ? "solicitud" : "solicitudes"}`, en: `${x.n} ${x.n === 1 ? "request" : "requests"}` }
      : { es: `${x.n} ${x.n === 1 ? "solicitud de cita" : "solicitudes de cita"}`, en: `${x.n} booking ${x.n === 1 ? "request" : "requests"}` };
    if (await avisarNegocio(x.biz, x.salud ? "biz_sal_cita_abrir" : "biz_cita_abrir", { cuantas, vence: venceTxt(x.vence) }, { href: `/panel/${x.biz}/hoy`, unaVez: `biz_cita_abrir:${x.biz}:${x.k}` })) hechos++;
  }
  return hechos;
}
