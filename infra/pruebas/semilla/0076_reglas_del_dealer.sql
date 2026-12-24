-- 24 dic (Va-1f) · SOLO SANDBOX · Las reglas de Pennsylvania para quien vende carros, para ver la pantalla del equipo con datos. En producción las pone el equipo con su fuente, en
-- Catálogo › Cargo del dealer, y las mira el abogado. New Jersey queda sin fila a propósito: así se ve lo que falta.
begin;
insert into dealer_rules (scope, topic, mode, num, alt, years, as_of, expires_on, source, source_url)
  select 'PA', v.* from (values
    ('doc_fee', 'cap', 40900, 49000, null::smallint, date '2026-12-24', date '2026-12-24' + 400, 'Departamento de Estado, lista del 13 ene 2026 (63 P.S. § 818.327)', 'https://www.pa.gov/agencies/dos'),
    ('max_rate', 'cap', 1800, 2100, 2::smallint, date '2026-12-24', date '2026-12-24' + 400, '12 Pa.C.S. § 6243 (muestra, por revisar)', null)) v (topic, mode, num, alt, years, as_of, expires_on, source, source_url)
   where not exists (select 1 from dealer_rules r where r.scope = 'PA' and r.topic = v.topic);
commit;
