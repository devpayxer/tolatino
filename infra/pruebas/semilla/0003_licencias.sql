-- Semilla del SANDBOX (solo pruebas): las licencias de los negocios de ejemplo del prototipo (attrs.lic), como
-- verificadas, para que la ficha «Licencia», la tarjeta y el filtro se vean con datos. Sin número (el prototipo lo
-- inventaba). Repetible: una viva por clave y negocio.
begin;
insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, status, source, sort, checked_at, next_review, expires_on)
select b.id, b.city_id, k.key,
       case when o.n = 1 and jsonb_typeof(b.category_attrs->'licL') = 'array' then jsonb_build_object('es', b.category_attrs->'licL'->>0, 'en', b.category_attrs->'licL'->>1) else k.title end,
       k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'valid', 'semilla', o.n, now(), (now() + interval '3 months')::date, (now() + interval '1 year')::date
  from businesses b cross join lateral jsonb_array_elements_text(case when jsonb_typeof(b.category_attrs->'lic') = 'array' then b.category_attrs->'lic' else '[]'::jsonb end) with ordinality o(k, n)
  join license_kinds k on k.key = o.k
 where b.is_demo
on conflict do nothing;
-- Las de ejemplo que ya estaban sin fecha (de esta semilla y de los demos): toda licencia verificada lleva la suya (1235). La de licor con ficha tiene la suya ahí.
update licenses l set expires_on = (now() + interval '1 year')::date, checked_at = clock_timestamp(), updated_at = now()
 where l.source = 'semilla' and l.status = 'valid' and l.expires_on is null and not exists (select 1 from alcohol_licenses al where al.license_id = l.id);
select licencias_refrescar(id) from businesses where is_demo and category_id = 'NEG-PRO';
commit;
