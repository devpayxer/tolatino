-- 24 dic (Va-1f) · SOLO SANDBOX · Las reglas de Pennsylvania para quien vende carros, para ver la pantalla del equipo con datos. En producción las pone el equipo con su fuente, en
-- Catálogo › Cargo del dealer, y las mira el abogado. New Jersey solo tiene el impuesto a propósito: así se ve lo que falta.
begin;
insert into dealer_rules (scope, topic, mode, num, alt, years, as_of, expires_on, source, source_url)
  select v.* from (values
    ('PA', 'doc_fee', 'cap', 40900, 49000, null::smallint, date '2026-12-24', date '2026-12-24' + 400, 'Departamento de Estado, lista del 13 ene 2026 (63 P.S. § 818.327)', 'https://www.pa.gov/agencies/dos'),
    ('PA', 'max_rate', 'cap', 1800, 2100, 2::smallint, date '2026-12-24', date '2026-12-24' + 400, '12 Pa.C.S. § 6243 (muestra, por revisar)', null),
    ('PA', 'car_tax', 'cap', 6000, 1, null, date '2026-12-24', date '2026-12-24' + 400, '61 Pa. Code § 31.44 (muestra, por revisar)', null),
    ('NJ', 'car_tax', 'cap', 6625, 1, null, date '2026-12-24', date '2026-12-24' + 400, 'N.J.A.C. 18:24-7.4, 6.625 % (muestra, por revisar)', null)) v (scope, topic, mode, num, alt, years, as_of, expires_on, source, source_url)
   where not exists (select 1 from dealer_rules r where r.scope = v.scope and r.topic = v.topic);
commit;
