-- 23 dic (Br-2) · SOLO SANDBOX · Las reglas de vivienda de Pennsylvania, para ver la pantalla del equipo con datos. En producción las pone el equipo con su fuente, en
-- Catálogo › Reglas de vivienda, y las mira el abogado. New Jersey queda sin fila a propósito: así se ve lo que falta.
begin;
insert into housing_rules (scope, topic, mode, num, note, as_of, expires_on, source, source_url)
  select 'PA', v.* from (values
    ('deposit', 'cap', 20, null::jsonb, date '2026-12-23', date '2026-12-23' + 400, '68 P.S. § 250.511a (primer año; después, un mes)', 'https://www.attorneygeneral.gov/'),
    ('app_fee', 'none', null, null, date '2026-12-23', date '2026-12-23' + 400, 'Pennsylvania no fija un tope (muestra, por revisar)', null),
    ('voucher', 'free', null, null, date '2026-12-23', date '2026-12-23' + 400, 'Ley estatal (muestra, por revisar)', null),
    ('eviction', 'court', null, '{"es":"En Pennsylvania, para sacar a un inquilino hace falta la orden de un juez. Nadie puede cambiar la cerradura ni cortar la luz para sacarte.","en":"In Pennsylvania, removing a tenant takes a judge’s order. No one can change the locks or cut the power to get you out."}'::jsonb, date '2026-12-23', date '2026-12-23' + 400, '68 P.S. § 250.501 y siguientes (muestra, por revisar)', null),
    ('senior', 'from', 62, null, date '2026-12-23', date '2026-12-23' + 400, '42 U.S.C. § 3607(b)', 'https://www.law.cornell.edu/uscode/text/42/3607')) v (topic, mode, num, note, as_of, expires_on, source, source_url)
   where not exists (select 1 from housing_rules h where h.scope = 'PA' and h.city_id is null and h.topic = v.topic);
commit;
