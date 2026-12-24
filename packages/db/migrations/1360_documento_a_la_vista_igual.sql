-- 1360 · 24 dic · documento_a_la_vista (1207): si el negocio no tiene ninguna especialidad oculta, contesta su documento de siempre, como ya hacía filtros_a_la_vista. Antes lo armaba otra vez
-- con las palabras en otro orden y, al encender el catálogo de una categoría, el puntaje de Buscar se movía un poco sin que nada hubiera cambiado. Lo ve pruebas/e2e/fiestas-sin-cambios.
-- compatible: misma firma; con algo oculto, la misma respuesta. Vuelta atrás: el cuerpo de la 1207. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function documento_a_la_vista(p_business text) returns tsvector language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$
begin
  return (select case when b.subcategory_ids <@ v.subs then b.search_doc else ts_filter(b.search_doc, '{a,c,d}')
      || setweight(to_tsvector('simple', unaccent(coalesce((select string_agg((s.name->>'es') || ' ' || (s.name->>'en'), ' ') from subcategories s where s.id = any (v.subs) and s.status = 'on'), ''))), 'B')
      || setweight(to_tsvector('simple', unaccent(coalesce((select concat_ws(' ', c.name->>'es', c.name->>'en', c.short->>'es', c.short->>'en') from categories c where c.id = b.category_id), ''))), 'B') end
      from businesses b cross join lateral (select subcategorias_a_la_vista(b.id) as subs) v where b.id = p_business);
end $$;

select tolatino_privilegios();
commit;
