-- Semilla de pruebas · Transporte (mandato TR-0) · A qué estado va cada servicio de ejemplo (items.svc_attrs.st). SOLO SANDBOX (regla 13: nunca corre contra producción).
-- Los servicios de la semilla 0021 no lo decían. Idempotente: solo donde falta. El del aeropuerto tiene además su autoridad entre estados (lleva a JFK y a Newark).
begin;

update items i set svc_attrs = i.svc_attrs || jsonb_build_object('st', v.st), updated_at = now()
  from (values ('van-express-nyc', 'Hazleton → Washington Heights', 'NY'), ('van-express-nyc', 'Hazleton → Paterson / Passaic', 'NJ'), ('van-express-nyc', 'Van completa a Nueva York', 'NY'),
               ('aeropuerto-seguro', 'A JFK', 'NY'), ('aeropuerto-seguro', 'A Newark (EWR)', 'NJ'),
               ('envios-quisqueya-cargo', null, 'XX'), (null, null, 'PA')) v(biz, nombre, st)
 where i.business_id in (select b.id from businesses b where b.is_demo and b.category_id = 'NEG-TRANS') and i.module = 'svc' and i.svc_kind in ('asiento', 'priv', 'caja', 'cotiza') and not (i.svc_attrs ? 'st')
   and (v.biz = i.business_id and (v.nombre is null or v.nombre = i.name->>'es')
        or v.biz is null and i.business_id not in ('van-express-nyc', 'envios-quisqueya-cargo') and not (i.business_id = 'aeropuerto-seguro' and i.name->>'es' in ('A JFK', 'A Newark (EWR)')));

insert into licenses (business_id, kind, title, issuer, number, status, city_id, source, sort, verified_at, next_review, checked_at, expires_on)
select b.id, k.key, k.title, null, 'MC-91090', 'valid', b.city_id, 'semilla', 2, now(), current_date + 365, now(), current_date + 365 from businesses b join license_kinds k on k.key = 'fmcsa_mc'
 where b.id = 'aeropuerto-seguro' and b.is_demo and not exists (select 1 from licenses l where l.business_id = b.id and l.kind = 'fmcsa_mc');

update licenses set expires_on = current_date + 365, checked_at = clock_timestamp(), updated_at = now() where business_id = 'aeropuerto-seguro' and source = 'semilla' and status = 'valid' and expires_on is null;
commit;
