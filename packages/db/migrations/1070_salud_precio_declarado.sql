-- 1070 · Carril Doctores (DO-1) · Precios y promesas. No borra nada y se puede correr dos veces.
-- (1) El precio de la consulta sin seguro lo dice el consultorio: deja de tener uno de fábrica ($85) y puede faltar (la app dice «Pregunta el precio»).
-- (2) El recordatorio de la cita no dice qué llevar: eso depende de la cita (video, sin seguro) y está dentro de la app.
-- (3) Los consultorios publicados antes de hoy tenían sus seguros y su precio solo en lo que contestaron al publicar: pasan a su herramienta. Lo que venía
--     marcado de fábrica en el alta ($85; Medicaid y Medicare juntos y nada más) no se da por dicho: queda por poner.
begin;
alter table health_settings alter column cash_cents drop not null, alter column cash_cents drop default;
comment on column health_settings.cash_cents is 'Precio de la consulta sin seguro que puso el consultorio (centavos). Null = no lo ha dicho: la app nunca pone uno.';

update notif_templates set body = '{"es":"Tu cita es {cuando} a las {hora}. Detalles en la app.","en":"Your visit is {cuando} at {hora}. Details in the app."}'
 where key = 'sal_cita_rec' and body::text like '%tarjeta del seguro%';

with b as (
  select x.id, x.category_attrs #> '{onb,tool}' as t from businesses x
   where x.category_id = 'NEG-SALUD' and jsonb_typeof(x.category_attrs #> '{onb,tool}') = 'object'
     and not exists (select 1 from health_settings h where h.business_id = x.id)
), l as (
  select b.id, coalesce((b.t ->> 'tele') = 'true', false) as tele,
         case when (b.t ->> 'cash') ~ '^[0-9]{1,3}$' and (b.t ->> 'cash')::int <> 85 and (b.t ->> 'cash')::int between 20 and 400 and (b.t ->> 'cash')::int % 5 = 0 then (b.t ->> 'cash')::int * 100 end as cash,
         coalesce((select array_agg(i.key order by i.sort, i.key) from insurers i where jsonb_typeof(b.t -> 'ins') = 'array' and (b.t -> 'ins') ? i.key), '{}') as ins
    from b
), n as (
  insert into health_settings (business_id, insurers, uninsured, cash_cents, tele)
  select id, case when ins @> array['medicaid', 'medicare'] and cardinality(ins) = 2 then '{}'::text[] else ins end, true, cash, tele from l
  on conflict (business_id) do nothing returning business_id, insurers
)
update businesses x set filter_values = array(select distinct unnest(x.filter_values || array['seguro'] || array(select k from unnest(n.insurers) k where k in ('medicaid', 'medicare', 'chip'))))
  from n where n.business_id = x.id and cardinality(n.insurers) > 0;
commit;
