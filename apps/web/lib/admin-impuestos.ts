import "server-only";
/* 9n-19 · Super Admin › Planes › Impuestos (LAUNCH L471): las reglas de tax_rules por ciudad y categoría — la vigente de cada par y las
   programadas — con quién y por qué. Solo lectura; el cambio es una regla NUEVA desde una fecha (acciones-planes.ts impuestoProgramar).
   s.cities: las ciudades de su rol (vacío = todas) o la elegida en el selector. */
import type { Staff } from "./admin";
import { db } from "./db";
import { CLASES_CON_TASA, type ClaseConTasa } from "./impuesto-clases";

export type ReglaImpuesto = { id: string; ciudadId: string; ciudad: string; cat: string; partes: number; mano: number; desde: string; vigente: boolean; motivo: string | null };

export async function reglasImpuesto(s: Staff): Promise<ReglaImpuesto[]> {
  const r = await db().query<{ id: string; city_id: string; ciudad: string; cat: string; parts_bp: number; labor_bp: number; desde: string; vigente: boolean; reason: string | null }>(
    `with v as (select distinct on (city_id, category_id) id from tax_rules where effective_from <= now() order by city_id, category_id, effective_from desc, id desc)
     select t.id::text, t.city_id, c.name as ciudad, t.category_id as cat, t.parts_bp, t.labor_bp, t.effective_from::text as desde, (t.id in (select id from v)) as vigente, t.reason
       from tax_rules t join cities c on c.id = t.city_id
      where (t.id in (select id from v) or t.effective_from > now()) and (cardinality($1::text[]) = 0 or t.city_id = any($1::text[]))
      order by c.sort, c.name, t.category_id, t.effective_from`, [s.cities]);
  return r.rows.map((x) => ({ id: x.id, ciudadId: x.city_id, ciudad: x.ciudad, cat: x.cat, partes: x.parts_bp, mano: x.labor_bp, desde: x.desde, vigente: x.vigente, motivo: x.reason }));
}

/* C-b1 (0572) · Las reglas por clase de artículo (tax_class_rules), por estado y por ciudad: la vigente y las programadas de cada clase. Solo para verlas y programarlas:
   la tasa que se cobra la da tasa_articulo en la base, nadie más (guardián impuestoPorClase). Los estados salen de las ciudades que hay, con el alcance de s.cities.
   sinTasa: las ciudades de ese ámbito que hoy no tienen tasa para esa clase, ni propia ni de su estado (lo de esa clase no se vende ahí). */
export type ReglaClase = { id: string; tasa: number; desde: string; motivo: string; fuente: string | null };
export type ClaseAmbito = { clase: ClaseConTasa; vigente: ReglaClase | null; programadas: ReglaClase[]; delEstado: number | null; sinTasa: string[] };
export type AmbitoClase = { k: string; tipo: "estado" | "ciudad"; estado: string; ciudad: string | null; clases: ClaseAmbito[] };

export async function reglasPorClase(s: Staff): Promise<AmbitoClase[]> {
  const [C, F, R] = await Promise.all([
    db().query<{ id: string; name: string; state: string; mia: boolean }>(
      `select c.id, c.name, c.state, (cardinality($1::text[]) = 0 or c.id = any($1::text[])) as mia from cities c
        where c.state in (select x.state from cities x where cardinality($1::text[]) = 0 or x.id = any($1::text[])) order by c.state, c.sort, c.name`, [s.cities]),
    // 0782 · Los estados donde no hay ciudad nuestra y sí un negocio de una de las suyas: sin poder poner su tasa, ese negocio no vendería nunca.
    db().query<{ state: string }>(`select distinct b.state from businesses b where b.state is not null and b.status = 'active' and (cardinality($1::text[]) = 0 or b.city_id = any($1::text[]))
        and not exists (select 1 from cities c where c.state = b.state) order by 1`, [s.cities]),
    db().query<{ id: string; k: string; clase: ClaseConTasa; tasa: number; desde: string; motivo: string; fuente: string | null; vigente: boolean }>(
      `with r as (select t.*, coalesce('e:' || t.state, 'c:' || t.city_id) as k from tax_class_rules t),
            v as (select distinct on (k, tax_class) id from r where effective_from <= now() order by k, tax_class, effective_from desc, id desc)
       select r.id::text, r.k, r.tax_class as clase, r.rate_pct::float8 as tasa, r.effective_from::text as desde, r.reason as motivo, r.source as fuente, (r.id in (select id from v)) as vigente
         from r where r.id in (select id from v) or r.effective_from > now() order by r.effective_from, r.id`),
  ]);
  const de = (k: string, clase: ClaseConTasa) => R.rows.filter((r) => r.k === k && r.clase === clase);
  const vig = (k: string, clase: ClaseConTasa) => de(k, clase).find((r) => r.vigente) ?? null;
  const regla = (r: (typeof R.rows)[number]): ReglaClase => ({ id: r.id, tasa: r.tasa, desde: r.desde, motivo: r.motivo, fuente: r.fuente });
  const clases = (k: string, estado: string, ciudades: typeof C.rows): ClaseAmbito[] => CLASES_CON_TASA.map((clase) => {
    const v = vig(k, clase), e = vig(`e:${estado}`, clase);
    return { clase, vigente: v ? regla(v) : null, programadas: de(k, clase).filter((r) => !r.vigente).map(regla), delEstado: e ? e.tasa : null,
      sinTasa: e ? [] : !ciudades.length ? [estado] : ciudades.filter((c) => !vig(`c:${c.id}`, clase)).map((c) => c.name) };
  });
  return [...new Set([...C.rows, ...F.rows].map((c) => c.state))].flatMap((estado) => {
    const mias = C.rows.filter((c) => c.state === estado && c.mia);
    return [{ k: `e:${estado}`, tipo: "estado" as const, estado, ciudad: null, clases: clases(`e:${estado}`, estado, mias) },
      ...mias.map((c) => ({ k: `c:${c.id}`, tipo: "ciudad" as const, estado, ciudad: c.name, clases: clases(`c:${c.id}`, estado, [c]) }))];
  });
}

/* Porción C · Lo que se le enseña al dueño en el editor de un artículo: la tasa de cada clase en su ciudad (la de la ciudad; si no hay, la de su estado; null = sin tasa
   todavía) y la de su ciudad para lo que no tiene clase. Solo para enseñarla: lo que se cobra lo da tasa_articulo (pruebas/e2e/impuesto-cobro.cjs compara las dos). */
export async function tasasDelLugar(ciudad: string, negocio: string): Promise<{ clases: Record<string, number | null>; ciudad: number | null; fuera: string | null }> {
  const r = await db().query<{ clase: ClaseConTasa; tasa: number }>(
    `select distinct on (t.tax_class) t.tax_class as clase, t.rate_pct::float8 as tasa
       from tax_class_rules t join cities c on c.id = $1::text join (select estado_negocio($2::text) as st) n on (t.city_id = c.id and n.st = c.state) or t.state = n.st
      where t.effective_from <= now() order by t.tax_class, (t.city_id is not null) desc, t.effective_from desc, t.id desc`, [ciudad, negocio]);
  const c = await db().query<{ pct: number | null; fuera: string | null }>(`select case when estado_negocio($2::text) = state then round(tax_rate * 100, 3)::float8 end as pct, nullif(estado_negocio($2::text), state) as fuera from cities where id = $1::text`, [ciudad, negocio]);
  return { clases: { exento: 0, ...Object.fromEntries(CLASES_CON_TASA.map((k) => [k, r.rows.find((x) => x.clase === k)?.tasa ?? null])) }, ciudad: c.rows[0]!.pct, fuera: c.rows[0]!.fuera };
}

/* 0782 · Los negocios cuya dirección está en otro estado que su ciudad y tienen a la venta algo sin tasa en ese estado: no se les vende hasta ponerla. Los del mismo
   estado que su ciudad ya salen arriba, por clase. */
export type SinTasaFuera = { id: string; nombre: string; ciudad: string; estado: string; n: number };
export async function negociosSinTasa(s: Staff): Promise<SinTasaFuera[]> {
  return (await db().query<SinTasaFuera>(
    `select b.id, b.name as nombre, c.name as ciudad, b.state as estado, x.n
       from businesses b join cities c on c.id = b.city_id
       cross join lateral (select count(*)::int as n from items i where i.business_id = b.id and i.module in ('menu', 'shop') and i.sell and i.removed_at is null and tasa_articulo_o_nula(i.id, b.city_id) is null) x
      where b.state is not null and b.state <> c.state and b.status = 'active' and x.n > 0 and (cardinality($1::text[]) = 0 or b.city_id = any($1::text[]))
      order by x.n desc, b.name limit 50`, [s.cities])).rows;
}
