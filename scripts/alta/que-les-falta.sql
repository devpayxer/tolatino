-- 23 dic · Qué les falta a los negocios que se dieron de alta ANTES de que sus respuestas llegaran a su herramienta. SOLO LEE: no cambia nada.
-- Uso: psql "$DATABASE_URL" -f scripts/alta/que-les-falta.sql
-- Ojo: en esas altas muchas preguntas venían contestadas de fábrica, así que «respondio» no prueba que lo dijo el dueño. Por eso no se copia solo:
-- se le pregunta a cada dueño, o lo decide el fundador (docs/diseno/plan/alta-17-categorias.md).
begin read only;
with a as (
  select b.id, b.category_id cat, b.status, b.created_at::date alta, b.category_attrs->'onb'->'own' own, b.category_attrs->'items' items,
         (select count(*) from items i where i.business_id = b.id) filas, exists (select 1 from licenses l where l.business_id = b.id) licencia
    from businesses b where b.category_attrs ? 'onb' and not b.is_demo)
select cat, id, status, alta, falta, respondio from a cross join lateral (
  select 'lo que vende: ' || jsonb_array_length(a.items) || ' en el alta, 0 en su panel' falta, a.items respondio where a.filas = 0 and jsonb_typeof(a.items) = 'array' and jsonb_array_length(a.items) > 0
  union all select 'licencia que dijo tener, sin revisar', a.own->'lic' where a.cat in ('NEG-NINOS', 'NEG-INMUEBLE', 'NEG-PRO') and not a.licencia and coalesce(a.own->>'lic', 'false') not in ('false', 'no', '')
  union all select 'su herramienta, sin poner', a.own where
       (a.cat = 'NEG-NOCHE' and not exists (select 1 from noche_settings s where s.business_id = a.id))
    or (a.cat in ('NEG-EDU', 'NEG-NINOS', 'NEG-DEPORTE') and not exists (select 1 from insc_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-FE' and not exists (select 1 from fe_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-INMUEBLE' and not exists (select 1 from inm_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-DEALER' and not exists (select 1 from dealer_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-FIESTA' and not exists (select 1 from fiesta_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-TRANS' and not exists (select 1 from trans_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-SALUD' and not exists (select 1 from health_settings s where s.business_id = a.id))
    or (a.cat in ('NEG-MERC', 'NEG-TIENDA') and not exists (select 1 from retail_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-FOOD' and not exists (select 1 from delivery_settings s where s.business_id = a.id))
    or (a.cat = 'NEG-HOGAR' and coalesce(a.own->>'h24', 'false') = 'true' and not exists (select 1 from trade_settings s where s.business_id = a.id and s.h24))
) x order by cat, alta, id;
rollback;
