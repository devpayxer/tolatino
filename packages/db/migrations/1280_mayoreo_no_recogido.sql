-- 1280 · S-89 en mayoreo (24 dic) · Lo que nadie recoge al por mayor se devuelve completo; si la misma persona lo hace varias veces, el mayorista lo sabe antes de aceptarle otro pedido
-- (docs/diseno/plan/s89-mayoreo.md, regla 10). Dos valores de Configuración.
-- compatible: dos claves nuevas; la app anterior no los lee. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('mayoreo_no_recogido_veces', 2, 10, 3, '{"es":"pedidos","en":"orders"}', 'negocios', '{"es":"Mayoreo · pedidos sin recoger antes de avisar","en":"Wholesale · uncollected orders before a warning"}',
    '{"es":"Cuando una persona deja sin recoger estos pedidos al por mayor, el mayorista lo ve y tiene que confirmar que lo sabe para aceptarle otro.","en":"When a person leaves this many wholesale orders uncollected, the wholesaler sees it and has to confirm they know before accepting another."}', 74),
  ('mayoreo_no_recogido_dias', 30, 365, 90, '{"es":"días","en":"days"}', 'negocios', '{"es":"Mayoreo · en cuántos días se cuentan","en":"Wholesale · days they are counted over"}',
    '{"es":"Los pedidos sin recoger de más atrás ya no cuentan.","en":"Uncollected orders from before that no longer count."}', 75)
on conflict (key) do nothing;

commit;
