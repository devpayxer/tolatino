import { ciudades } from "./ubicacion";
import { db } from "./db";

/* El pie de la web: las ciudades salen de `cities` (estado: «on» = ACTIVA, las demás PRONTO) y el conteo de negocios verificados de la ciudad
   es real (negocios activos con sello en business_stats_cache). Solo lectura. */
export type DatosPie = { ciudades: { id: string; n: string; estado: string; activa: boolean }[]; verificados: number };

export async function datosPie(ciudadId: string | null | undefined): Promise<DatosPie> {
  const [cs, n] = await Promise.all([
    ciudades().catch(() => []),
    ciudadId
      ? db().query<{ n: string }>(
          `select count(*)::text as n from businesses b join business_stats_cache s on s.business_id = b.id
            where b.city_id = $1 and b.status = 'active' and s.verified`, [ciudadId]).then((r) => Number(r.rows[0]?.n ?? 0)).catch(() => 0)
      : Promise.resolve(0),
  ]);
  return { ciudades: cs.map((c) => ({ id: c.id, n: c.name, estado: c.state, activa: c.status === "on" })), verificados: n };
}
