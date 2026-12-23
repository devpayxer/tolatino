-- 23 dic (Br-1) · SOLO SANDBOX · La referencia de la cuota estimada para ver las casas de muestra con su cuota. La tasa de una casa es la de Freddie Mac del 17 dic 2026 y el
-- impuesto de PA el de Tax Foundation; el resto son números de muestra y lo dicen. Vence como las de verdad: después la renueva el equipo en Catálogo › Cuota de una casa.
begin;
insert into mortgage_references (loan, rate_bp, months, mi_bp, as_of, expires_on, source, source_url)
  select * from (values ('casa', 715, 360, 60, date '2026-12-17', date '2026-12-17' + 60, 'Freddie Mac PMMS (seguro hipotecario: muestra)', 'https://www.freddiemac.com/pmms'),
    ('movil', 950, 240, 60, date '2026-12-17', date '2026-12-17' + 60, 'Número de muestra', null)) v (loan, rate_bp, months, mi_bp, as_of, expires_on, source, source_url)
   where not exists (select 1 from mortgage_references m where m.loan = v.loan);
insert into home_cost_references (scope, tax_bp, insurance_bp, as_of, expires_on, source, source_url)
  select 'PA', 126, 40, date '2026-12-17', date '2026-12-17' + 540, 'Tax Foundation 2026 (seguro: muestra)', 'https://taxfoundation.org/location/pennsylvania/' where not exists (select 1 from home_cost_references where scope = 'PA');
commit;
