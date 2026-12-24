import "server-only";
import type { PoolClient } from "pg";
import type { PasoCita } from "./citas-flujo";

/* Equipo E-6 · LA regla de quién decide sobre una cita, una sola (docs/diseno/plan/carril-equipo.md). La pregunta citaPaso (lib/citas-flujo.ts) dentro de su transacción, con la cita
   bloqueada; la lista y el detalle de «Mis citas» (lib/citas-quien.ts) usan las mismas condiciones. Aparte de citas-quien.ts para que citas-flujo no se importe a sí mismo.
   «todo»: tiene «Hoy y pedidos» (o es el dueño). «mia»: solo «Mis citas», y esta la atiende él. null: no es suya; para él no existe. Quien renta un espacio siempre es «mia»: la base nunca le da «ord» (equipo_hoy, 1353).
   Guardián misCitasSoloLoMio. */
export type QuienCita = "todo" | "mia";
export const PASOS_SUYOS: ReadonlySet<PasoCita> = new Set<PasoCita>(["llego", "camino", "llegue", "empezar", "listo", "nadie"]);
export async function quienCita(c: { query: PoolClient["query"] }, negocio: string, persona: string, o: { mid: string | null }): Promise<QuienCita | null> {
  return (await c.query<{ q: QuienCita | null }>(
    `select case when equipo_hoy_puede($1, $2::uuid, '{ord}') then 'todo'
                 when exists (select 1 from equipo_hoy e where e.member_id = $3::uuid and e.business_id = $1 and e.user_id = $2::uuid and 'own' = any(e.partes)) then 'mia' end as q`,
    [negocio, persona, o.mid])).rows[0]?.q ?? null;
}
