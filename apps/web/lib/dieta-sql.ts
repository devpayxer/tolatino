import { cfgSql } from "./config";
import { filtroDieta, type Dietary } from "./dieta";
import { PLATO_VIVO, SECCION_MENU_VISIBLE } from "./visible-publico";

/* C-6, pieza 2 (docs/diseno/plan/c6-menu-y-alergias.md, regla 5) · Los filtros de dieta en la categoría y en Buscar. Un negocio cumple «Sin maní» y «Vegano» a la vez solo si UN plato
   suyo, de los que su página enseña (las mismas reglas que lib/buscar-platos.ts), tiene declaradas las dos cosas. Lo no dicho nunca cumple (items.dietary, índice 0851).
   Comparado: Uber Eats y DoorDash (dieta, envío $0 y tiempo en la lista de restaurantes). */
export const PREFIJO_DIETA = "dieta-";
export const claveDieta = (k: string): string | null => (k.startsWith(PREFIJO_DIETA) && filtroDieta(k.slice(PREFIJO_DIETA.length)) ? k.slice(PREFIJO_DIETA.length) : null);
/* Lo que hay que haber declarado para cumplir todos. null = se contradicen o no hay ninguno. */
export function declarado(ids: readonly string[]): Dietary | null {
  const d: Dietary = {};
  for (const id of ids) { const f = filtroDieta(id); if (!f || (d[f.clave] && d[f.clave] !== f.v)) return null; d[f.clave] = f.v; }
  return Object.keys(d).length ? d : null;
}
/* `b` el negocio, `s` su business_stats_cache (como en lib/categoria.ts); `par` el parámetro con lo declarado (jsonb). */
export const CON_PLATO_DECLARADO = (par: string) => `('menu' = any(b.modules_on) and not (coalesce(b.modules_off, '{}'::jsonb) ? 'menu') and exists (
    select 1 from items i join item_sections sec on sec.id = i.section_id and ${SECCION_MENU_VISIBLE("sec")}
     where i.business_id = b.id and i.removed_at is null and i.dietary <> '{}'::jsonb and i.dietary @> ${par}::jsonb and ${PLATO_VIVO("i")}
       and (s.plan = 'pro' or (select count(*) from items i2 join item_sections s2 on s2.id = i2.section_id and ${SECCION_MENU_VISIBLE("s2")}
             where i2.business_id = i.business_id and ${PLATO_VIVO("i2")} and (s2.sort, s2.id, i2.sort, i2.id) < (sec.sort, sec.id, i.sort, i.id)) < ${cfgSql("free_items")})))`;

/* Envío y tiempo: solo de quien lleva a domicilio hoy (su interruptor y la etiqueta de la categoría). Tiempo = lo que tarda en prepararlo más el camino, lo mismo que dice su página. */
export const ENVIO = ["envio0", "llega30", "llega45"] as const;
export const CON_ENVIO = (k: (typeof ENVIO)[number]) => `(b.filter_values @> array['delivery']::text[] and exists (select 1 from delivery_settings ds where ds.business_id = b.id and ds.delivery
    and ${k === "envio0" ? "ds.fee_cents = 0 and coalesce((ds.tramos->0->>'fee')::int, 0) = 0" : `ds.prep_min + ds.travel_min <= ${k === "llega30" ? 30 : 45}`}))`;
