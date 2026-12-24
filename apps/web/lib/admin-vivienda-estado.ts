import "server-only";
import { db } from "./db";
import { HOY_ADMIN } from "./admin-cuota";
import type { Tema } from "./vivienda-estado";

/* 23 dic (Br-2) · Catálogo › Reglas de vivienda: lo que manda hoy por estado y tema (housing_rules, 1042) y los estados con ciudades que no lo tienen. Nada se edita ni se borra: se pone
   una fila nueva con su fuente. Las de una ciudad salen aparte: mandan sobre la de su estado. */
export type FilaRegla = { st: string; ciudad: string | null; topic: Tema; mode: string; num: number | null; note: { es: string; en: string } | null; desde: string; hasta: string; vencida: boolean; fuente: string; url: string | null; quien: string | null };
export type ReglasAdmin = { hoy: string; reglas: FilaRegla[]; estados: { st: string; ciudades: number }[]; ciudades: { id: string; n: string; st: string }[]; admin: boolean };
export async function reglasAdmin(admin: boolean): Promise<ReglasAdmin> {
  const [r, e] = await Promise.all([
    db().query<FilaRegla>(`select distinct on (h.scope, h.city_id, h.topic) h.scope as st, ci.name as ciudad, h.topic, h.mode, h.num, h.note, h.as_of::text as desde, h.expires_on::text as hasta, h.expires_on <= ${HOY_ADMIN} as vencida,
        h.source as fuente, h.source_url as url, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as quien
      from housing_rules h left join cities ci on ci.id = h.city_id left join users u on u.id = h.created_by where h.as_of <= ${HOY_ADMIN} order by h.scope, h.city_id, h.topic, h.as_of desc, h.id desc`),
    db().query<{ id: string; n: string; st: string; hoy: string }>(`select id, name as n, state as st, ${HOY_ADMIN}::text as hoy from cities where state is not null order by state, name`),
  ]);
  const st = new Map<string, number>(); for (const x of e.rows) st.set(x.st, (st.get(x.st) ?? 0) + 1);
  return { hoy: e.rows[0]?.hoy ?? "", reglas: r.rows, estados: [...st].map(([k, n]) => ({ st: k, ciudades: n })), ciudades: e.rows.map(({ id, n, st: s }) => ({ id, n, st: s })), admin };
}
