import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { SIN_ABOGADO } from "./catalogo-sub";
import { TOPE_SUBS } from "./especialidades-comun";

/* Especialidades de un negocio (businesses.subcategory_ids, en orden: la primera es la principal). Una sola regla para quien las cambia desde el equipo:
   de la categoría del negocio, encendidas, sin repetir, de 1 a TOPE_SUBS. El alta («Publica») resuelve las suyas por nombre contra subcategorias_vivas
   (misma vista de encendidas) y corta en TOPE_SUBS. El documento de búsqueda del negocio se recalcula solo (trigger businesses_search_doc, en cada update).
   Los servicios ligados a una que se quita no se tocan (items.subcategory_id queda como está; el panel lo tolera). */
const SUB = /^NEG-[A-Z]+-\d{2,3}$/;
type Q = Pick<PoolClient, "query">;
export type Opcion = { id: string; es: string; en: string; encendida: boolean; perfil: boolean; servicios: number };

/* Devuelve la lista limpia o el motivo del rechazo (es/en). `tiene` = las que el negocio ya tenía: una que revisa un abogado se conserva, pero nadie la agrega (C-0a). */
export async function validarEspecialidades(c: Q, categoria: string, ids: unknown, tiene: readonly string[] = []): Promise<{ ok: true; ids: string[] } | { ok: false; es: string; en: string }> {
  const L = Array.isArray(ids) ? ids : [];
  if (!L.length) return { ok: false, es: "Deja al menos una especialidad.", en: "Keep at least one specialty." };
  if (L.length > TOPE_SUBS) return { ok: false, es: `Hasta ${TOPE_SUBS} especialidades.`, en: `Up to ${TOPE_SUBS} specialties.` };
  if (L.some((x) => typeof x !== "string" || !SUB.test(x))) return { ok: false, es: "Esa especialidad no existe.", en: "That specialty does not exist." };
  const u = L as string[];
  if (new Set(u).size !== u.length) return { ok: false, es: "Una especialidad no puede repetirse.", en: "A specialty cannot be repeated." };
  const n = (await c.query<{ n: number }>(`select count(*)::int as n from subcategories where category_id = $1 and status = 'on' and id = any($2::text[])`, [categoria, u])).rows[0]!.n;
  if (n !== u.length) return { ok: false, es: "Todas deben ser de la categoría del negocio y estar encendidas.", en: "All must belong to the business category and be turned on." };
  const nuevas = u.filter((x) => !tiene.includes(x));
  const ab = nuevas.length ? (await c.query<{ es: string; en: string }>(`select s.name->>'es' as es, coalesce(s.name->>'en', s.name->>'es') as en from subcategories s where s.id = any($1::text[]) and not (${SIN_ABOGADO("s.id")}) order by s.sort limit 1`, [nuevas])).rows[0] : undefined;
  if (ab) return { ok: false, es: `«${ab.es}» la revisa un abogado: todavía no se agrega a ningún negocio.`, en: `“${ab.en}” is under legal review: it can’t be added to any business yet.` };
  return { ok: true, ids: u };
}

/* Para la ficha 360: las especialidades de la categoría (encendidas, más las que el negocio ya tiene aunque estén apagadas), con si tienen
   experiencia propia (perfil) y cuántos servicios del negocio están ligados a cada una. Dos consultas, sin N+1. */
export async function opcionesEspecialidades(negocio: string, categoria: string): Promise<{ actuales: string[]; opciones: Opcion[]; tope: number }> {
  const actuales = (await db().query<{ ids: string[] }>(`select subcategory_ids as ids from businesses where id = $1`, [negocio])).rows[0]?.ids ?? [];
  const r = await db().query<{ id: string; es: string; en: string; st: string; perfil: boolean; n: number }>(
    `select s.id, s.name->>'es' as es, coalesce(s.name->>'en', s.name->>'es') as en, s.status as st, (p.subcategory_id is not null) as perfil,
            (select count(*)::int from items i where i.business_id = $1 and i.module = 'svc' and i.removed_at is null and i.subcategory_id = s.id) as n
       from subcategories s left join subcategory_profiles p on p.subcategory_id = s.id
      where (s.category_id = $2 and s.status = 'on' and ${SIN_ABOGADO("s.id")}) or s.id = any($3::text[])
      order by s.status = 'on' desc, s.sort, s.id`, [negocio, categoria, actuales]);
  return { actuales, tope: TOPE_SUBS, opciones: r.rows.map((x) => ({ id: x.id, es: x.es, en: x.en, encendida: x.st === "on", perfil: x.perfil, servicios: x.n })) };
}
