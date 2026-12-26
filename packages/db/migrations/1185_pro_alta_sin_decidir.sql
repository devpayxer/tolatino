-- 1185 · 24 dic · Profesionales (PR-2a, pieza G): «Pon en tu página tus servicios guardados» contaba también lo que la oficina ocultó a propósito. Lo que crea el alta lleva la marca
--   svc_attrs.alta hasta que la oficina lo guarda, lo muestra o lo oculta (el panel la quita). Es la función de la 1184 con esa marca, y nada más.
-- compatible: la app anterior no lee la marca. Vuelta atrás: volver a poner la función de la 1184; la marca que quede no estorba.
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
         case when x.unidad = 'mes' then '{"alta":true,"mes":true}'::jsonb else '{"alta":true}'::jsonb end, false, x.unidad = 'gratis', (x.o - 1)::int, sub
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

-- Lo que la 1184 creó y nadie ha tocado.
update items i set svc_attrs = i.svc_attrs || '{"alta":true}'::jsonb from businesses b
 where b.id = i.business_id and b.category_id = 'NEG-PRO' and b.category_attrs ? 'items_alta' and i.module = 'svc' and not i.sell and i.removed_at is null and i.updated_at = i.created_at
   and i.created_at = (select min(z.created_at) from items z where z.business_id = b.id and z.module = 'svc') and not i.svc_attrs ? 'alta';

select tolatino_privilegios();
commit;
