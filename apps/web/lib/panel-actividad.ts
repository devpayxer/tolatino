import "server-only";
import { valores } from "./config";
import { db } from "./db";
import { puedeParte, type Acceso } from "./panel";
import { citasTapadas } from "./citas-panel";

/* E-3 (cambios 8 y 20 del plan de Auto, mandato E) · Panel › «Tu actividad por servicio»: por subcategoría de Auto, las solicitudes que le llegaron al
   negocio, las que respondió, las que la persona eligió, sus citas y su tiempo de respuesta, frente a la mediana de su ciudad.
   - Solo lo de ESTE negocio (business_id de quien mira, nunca un parámetro de la pantalla) y solo conteos y minutos: nunca una fila de solicitud ni una persona.
   - La parte que la abre es «Lo que vendes» (cat): sin ella no se consulta nada. La vista de solo lectura del equipo (parte «all») la ve igual.
   - La mediana de la ciudad sale de svc_resp_ciudad (0515): derivada, cacheada (se rehace si pasaron más de 6 horas, con candado) y nunca se calcula sobre
     todos los talleres en cada apertura. Solo se devuelve si, SIN contar al propio negocio, hay act_mediana_n negocios o más (con 2 talleres en la ciudad
     el tiempo del otro se despejaría); no se redondea para suplir un mínimo que no llega. Sin subcategoría no se compara. */
export type FilaActividad = {
  sub: string; es: string; en: string; solicitudes: number; respondidas: number; elegidas: number; citas: number | null; // citas null: S-99
  minResp: number | null;                        // la mediana propia, en minutos (con al menos una respuesta)
  ciudad: { mediana: number; negocios: number } | null; // la de la ciudad: nula si no llega al mínimo sin el propio
};
export type ActividadPanel = { dias: number; filas: FilaActividad[]; minNegocios: number; sinCitas: boolean }; // sinCitas: S-99
export const DIAS_ACTIVIDAD = 30, VIEJA_H = 6;

export async function actividadPanel(acc: Acceso): Promise<ActividadPanel | null> {
  if (!puedeParte(acc.partes, "cat") || acc.negocio.category_id !== "NEG-AUTO") return null;
  const id = acc.negocio.id, ciudad = acc.negocio.city_id;
  const tapadas = await citasTapadas(id); // Seguridad · S-99
  const cfg = await valores("act_mediana_n");
  const minN = Number(cfg.act_mediana_n) || 5;
  const r = await db().query<{ sub: string; es: string | null; en: string | null; sol: number; resp: number; elegidas: number; r90: number; med: number | null; citas: number }>(
    `with t as (select coalesce(r.subcategory_id, '') as sub, t.status, t.answered_at, r.created_at
                  from request_targets t join service_requests r on r.id = t.request_id
                 where t.business_id = $1 and r.rubro = 'auto' and r.created_at > now() - interval '90 days'),
          g as (select sub,
                       count(*) filter (where created_at > now() - make_interval(days => $2))::int as sol,
                       count(answered_at) filter (where created_at > now() - make_interval(days => $2))::int as resp,
                       count(*) filter (where status = 'used' and created_at > now() - make_interval(days => $2))::int as elegidas,
                       count(answered_at)::int as r90,
                       percentile_cont(0.5) within group (order by greatest(0, extract(epoch from answered_at - created_at)) / 60) filter (where created_at > now() - make_interval(days => $2)) as med
                  from t group by sub),
          c as (select coalesce(case when o.details->>'svcId' ~ '^\\d{1,18}$' then item_subcategoria((o.details->>'svcId')::bigint) end, '') as sub, count(*)::int as citas
                  from operations o where o.business_id = $1 and o.kind = 'appointment' and o.sent_at > now() - make_interval(days => $2) and not $3::boolean group by 1)
     select coalesce(g.sub, c.sub) as sub, s.name->>'es' as es, s.name->>'en' as en, coalesce(g.sol, 0) as sol, coalesce(g.resp, 0) as resp, coalesce(g.elegidas, 0) as elegidas,
            coalesce(g.r90, 0) as r90, g.med, coalesce(c.citas, 0) as citas
       from g full join c on c.sub = g.sub left join subcategorias_vivas s on s.id = coalesce(g.sub, c.sub)
      order by coalesce(g.sol, 0) desc, 1`, [id, DIAS_ACTIVIDAD, tapadas]);
  // La mediana de la ciudad: del derivado (se rehace sola si está vieja). Un error del barrido no tumba el panel: sin comparación.
  let med = new Map<string, { m: number; n: number }>();
  try {
    const v = (await db().query<{ vieja: boolean }>(`select coalesce((select corrida_en < now() - make_interval(hours => $1) from svc_resp_ciudad_meta where id = 1), true) as vieja`, [VIEJA_H])).rows[0]?.vieja;
    if (v) await db().query(`select svc_resp_ciudad_rehacer()`);
    const subs = r.rows.map((x) => x.sub).filter(Boolean);
    if (subs.length) med = new Map((await db().query<{ sub: string; m: number; n: number }>(
      `select subcategory_id as sub, mediana_min as m, negocios as n from svc_resp_ciudad where city_id = $1 and subcategory_id = any($2::text[])`, [ciudad, subs])).rows.map((x) => [x.sub, { m: x.m, n: x.n }]));
  } catch { /* sin comparación */ }
  const filas = r.rows.map((x): FilaActividad => {
    const c = x.sub ? med.get(x.sub) : undefined;
    // Sin contar al propio: si este negocio respondió en la subcategoría, pudo haber entrado en la mediana (se descuenta uno, por seguridad).
    const otros = c ? c.n - (x.r90 > 0 ? 1 : 0) : 0;
    return { sub: x.sub, es: x.sub ? x.es ?? x.sub : "Sin subcategoría", en: x.sub ? x.en ?? x.es ?? x.sub : "No subcategory", solicitudes: x.sol, respondidas: x.resp, elegidas: x.elegidas, citas: tapadas ? null : x.citas,
      minResp: x.med != null ? Math.round(Number(x.med)) : null, ciudad: c && otros >= minN ? { mediana: c.m, negocios: otros } : null };
  });
  return { dias: DIAS_ACTIVIDAD, filas, minNegocios: minN, sinCitas: tapadas };
}
