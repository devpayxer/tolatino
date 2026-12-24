-- Semilla del SANDBOX (solo pruebas): los dealers de ejemplo con carros llevan su licencia de dealer verificada, con número y fecha de ejemplo; sin ella sus carros no salen (1303). Repetible.
begin;
insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, number, status, source, sort, checked_at, verified_at, next_review, expires_on)
select b.id, b.city_id, k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'EJEMPLO-' || upper(left(md5(b.id), 6)), 'valid', 'semilla', 1, now(), now(),
       (now() + interval '3 months')::date, (now() + interval '1 year')::date
  from businesses b join license_kinds k on k.key = 'pa_dealer'
 where b.is_demo and exists (select 1 from vehicle_listings v where v.business_id = b.id)
on conflict do nothing;
select licencias_refrescar(b.id) from businesses b where b.is_demo and exists (select 1 from vehicle_listings v where v.business_id = b.id);
commit;
