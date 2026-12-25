-- 1184 · 24 dic · Profesionales (PR-2a, pieza F): el alta con el catálogo apagado guardaba los servicios en category_attrs.items, donde la ficha y el panel no los leen (S1).
--   Desde aquí son servicios de verdad: con el nombre y el precio del alta, SIN vender (varios precios venían sugeridos: nada sale sin que la oficina lo revise).
--   Una sola regla para el alta (publicar) y para lo que ya estaba guardado. Va también el plazo de la Ayuda de un trámite contratado: 12 meses.
-- compatible: la app anterior sigue guardando la lista; la próxima vez que corra esta función (no hay otra) no hace falta. Lo guardado no se borra: pasa a category_attrs.items_alta.
--   Lo que publique la app anterior entre una y otra se queda en la lista (la categoría está apagada).
-- Vuelta atrás: perfil_fuerza y SERVICIOS_CONTADOS ya miran las filas; puede quedarse. Idempotente: solo si la oficina no tiene ningún servicio.
begin;
set local lock_timeout = '5s';

create or replace function pro_servicios_de_alta(bid text) returns int language plpgsql as $$
declare j jsonb; subs text[]; sub text; seccion bigint; n int;
begin
  select b.category_attrs->'items', b.subcategory_ids into j, subs from businesses b where b.id = bid and b.category_id = 'NEG-PRO' for update;
  if j is null or jsonb_typeof(j) <> 'array' or jsonb_array_length(j) = 0 or exists (select 1 from items i where i.business_id = bid and i.module = 'svc') then return 0; end if;
  -- Su subcategoría solo si no hay duda: la oficina tiene una y no es de «una vez». Con varias no se adivina (una de inmigración colgada de otra se saltaría su control): sin
  -- subcategoría es un caso, y el control mira las de la oficina entera.
  select u.id into sub from unnest(subs) u(id) join subcategories s on s.id = u.id and s.category_id = 'NEG-PRO' left join subcategory_profiles p on p.subcategory_id = u.id
   where coalesce(p.path, 'caso') <> 'una_vez' and cardinality(subs) = 1;
  insert into item_sections (business_id, module, name, sort) values (bid, 'svc', '{"es":"Servicios","en":"Services"}', (select coalesce(max(x.sort), -1) + 1 from item_sections x where x.business_id = bid and x.module = 'svc')) returning id into seccion;
  insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, svc_kind, svc_attrs, sell, is_free, sort, subcategory_id)
  select bid, 'svc', seccion, jsonb_build_object('es', x.es, 'en', x.en), jsonb_build_object('es', x.descr, 'en', ''), case when x.unidad = 'gratis' then 0 else x.cents end, x.dur,
         case when x.unidad = 'gratis' or x.unidad not in ('desde', 'mes', 'hora') and x.es ~* '^consulta' then 'cons' when x.unidad = 'desde' then 'cotiza' when x.unidad = 'hora' then 'hora' else 'fijo' end,
         case when x.unidad = 'mes' then '{"mes":true}'::jsonb else '{}'::jsonb end, false, x.unidad = 'gratis', (x.o - 1)::int, sub
    from (select e.o, left(btrim(e.v->>'name'), 50) as es, left(btrim(coalesce(nullif(e.v->>'ne', ''), e.v->>'name')), 50) as en, left(coalesce(e.v->>'desc', ''), 120) as descr, coalesce(e.v->>'unit', 'fijo') as unidad,
                 case when jsonb_typeof(e.v->'price') = 'number' then least(1000000, greatest(0, round((e.v->>'price')::numeric * 100)))::int else 0 end as cents,
                 case when jsonb_typeof(e.v->'dur') = 'number' and (e.v->>'dur')::numeric between 5 and 480 then (e.v->>'dur')::numeric::int else 30 end as dur
            from jsonb_array_elements(j) with ordinality e(v, o) where jsonb_typeof(e.v) = 'object' and e.o <= 60) x
   where char_length(x.es) >= 2;
  select count(*) into n from items i where i.section_id = seccion;
  if n = 0 then delete from item_sections where id = seccion; return 0; end if;
  update businesses set category_attrs = (category_attrs - 'items') || jsonb_build_object('items_alta', j) where id = bid;
  insert into booking_policies (business_id) values (bid) on conflict (business_id) do nothing;
  return n;
end $$;

-- Los servicios de Profesionales cuentan aunque no estén ligados a una subcategoría (0529): los que la oficina hizo a mano también se ven en su página.
update categories set counts_loose_rows = true where id = 'NEG-PRO' and not counts_loose_rows;

-- Lo que ya estaba guardado así.
with v as materialized (select b.id, b.city_id from businesses b where b.category_id = 'NEG-PRO' and jsonb_typeof(b.category_attrs->'items') = 'array'),
     h as materialized (select v.id, v.city_id, pro_servicios_de_alta(v.id) as n from v)
insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after)
select 'system', '1184', 'alta.servicios', 'business', h.id, h.city_id, jsonb_build_object('filas', h.n, 'sin_vender', true) from h where h.n > 0;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('pro_ayuda_meses', 1, 24, 12, '{"es":"meses","en":"months"}', 'salud_pro', '{"es":"Profesionales · ayuda con un trámite terminado","en":"Professionals · help with a finished case"}',
    '{"es":"Meses desde que terminó un trámite contratado en los que el cliente todavía puede pedir ayuda: una multa o un rechazo llega tarde. Una consulta sola o una cita de una vez: 7 días.","en":"Months after a hired case ended when the client can still ask for help: a fine or a denial arrives late. A consultation only or a one-time appointment: 7 days."}', 56)
on conflict (key) do nothing;

update business_stats_cache s set profile_strength = perfil_fuerza(b.id), updated_at = now() from businesses b where b.id = s.business_id and b.category_id = 'NEG-PRO' and s.profile_strength is distinct from perfil_fuerza(b.id);

select tolatino_privilegios();
commit;
