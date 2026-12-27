import "server-only";
import type { Staff } from "./admin";
import { txAcceso } from "./acceso-db";

/* 24 dic (KG + JP, pieza 6a; dinero) · «Planes por convertir», EN SECO: qué pondría la conversión en los planes del Hogar que todavía no llevan su registro por mes. Lee la misma cuenta que
   ella (plan_meses_calcular, 1270) en una transacción de SOLO LECTURA: aquí no se convierte ni se escribe nada, y nada de aquí lo enciende. Solo para quien ve cobros (tx:ver), en sus ciudades.
   Guardián planUnMesUnPago. Prueba: pruebas/e2e/plan-meses-colas.cjs. */
export type CasoSeco = { estado: string; motivo: string; filas: number; planes: number };
export type PlanSeco = { id: string; numero: string; negocio: string; st: string; revisa: { mes: string; motivo: string }[]; filas: number };
export type InformeSeco = { mirados: number; faltan: boolean; fijos: number; ya: number; casos: CasoSeco[]; revision: { filas: number; planes: number }; lista: PlanSeco[]; sigue: string | null };
const TOPE = "5000";
const PAGINA = 50;
const CIUD = "(cardinality($1::text[]) = 0 or s.city_id = any($1::text[]))";
const SIN = "not exists (select 1 from plan_months m where m.plan_id = s.id)";
export async function planesPorConvertir(s: Staff, ver: "revision" | "todos", desde: string | null): Promise<InformeSeco | null> {
  if (!s.puede("tx", "ver")) return null;
  return txAcceso({ equipo: s.id }, async (c) => {
    await c.query("set transaction read only");
    await c.query("set local statement_timeout = '15s'");
    const t = (await c.query<{ fijos: number; ya: number; faltan: boolean }>(`select (count(*) filter (where s.visit_months is not null))::int as fijos, (count(*) filter (where not ${SIN}))::int as ya, count(*) filter (where s.visit_months is null and ${SIN}) > ${TOPE} as faltan
        from plan_subscriptions s where ${CIUD}`, [s.cities])).rows[0]!;
    const r = (await c.query<{ mirados: number; casos: CasoSeco[]; rf: number; rp: number; lista: PlanSeco[] }>(
      `with p as materialized (select s.id, s.status, s.business_id, s.operation_id from plan_subscriptions s where ${CIUD} and s.visit_months is null and ${SIN} order by s.id limit ${TOPE}),
            x as materialized (select p.id, k.mes, k.estado, k.motivo from p cross join lateral plan_meses_calcular(p.id) k),
            g as (select estado, motivo, count(*)::int as filas, count(distinct id)::int as planes from x group by 1, 2),
            l as (select p.id, p.status, p.business_id, p.operation_id, (select count(*)::int from x where x.id = p.id) as filas, coalesce((select jsonb_agg(jsonb_build_object('mes', x.mes, 'motivo', x.motivo) order by x.mes) from x where x.id = p.id and x.estado = 'review'), '[]'::jsonb) as revisa
                    from p where p.id > $3::bigint and ($2 = 'todos' or exists (select 1 from x where x.id = p.id and x.estado = 'review')) order by p.id limit 51)
       select (select count(*)::int from p) as mirados, coalesce((select jsonb_agg(to_jsonb(g) order by g.estado, g.filas desc, g.motivo) from g), '[]'::jsonb) as casos,
              (select count(*)::int from x where estado = 'review') as rf, (select count(distinct id)::int from x where estado = 'review') as rp,
              coalesce((select jsonb_agg(jsonb_build_object('id', l.id::text, 'numero', o.number, 'negocio', b.name, 'st', l.status, 'filas', l.filas, 'revisa', l.revisa) order by l.id) from l join operations o on o.id = l.operation_id join businesses b on b.id = l.business_id), '[]'::jsonb) as lista`,
      [s.cities, ver, /^\d{1,18}$/.test(desde ?? "") ? desde : "0"])).rows[0]!;
    const lista = r.lista.slice(0, PAGINA);
    return { mirados: r.mirados, faltan: t.faltan, fijos: t.fijos, ya: t.ya, casos: r.casos, revision: { filas: r.rf, planes: r.rp }, lista, sigue: r.lista.length > PAGINA ? lista[lista.length - 1]!.id : null };
  });
}
