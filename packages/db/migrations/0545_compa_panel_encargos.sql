-- 0545 · P-2 (DB; plan docs/diseno/plan/productos-p2.md) · La agenda de encargos del panel en la guía de El Compa: así sabe llevar ahí a quien la puede abrir
-- (la misma parte que pide la página: «Hoy y pedidos»). needs 'delivery' es la condición de «Comida con Pedidos en línea», que es donde hay encargos.
-- Vuelta atrás: update compa_panel_guide set enabled = false where code = 'encargos'.
begin;
insert into compa_panel_guide (code, ruta, parte, needs, title, what, help_slugs, words, sort) values
  ('encargos', 'encargos', 'ord', 'delivery', '{"es":"Encargos","en":"Special orders"}',
    '{"es":"La agenda por fecha de lo que te pidieron con anticipación, los que esperan respuesta y sus productos y ajustes.","en":"The calendar by date of what was ordered ahead, the ones awaiting your reply and their items and settings."}',
    '{panel-encargos}', '{encargo,encargos,pastel,pasteles,tamales,anticipacion,special order,special orders,cake}', 55)
on conflict (code) do update set ruta = excluded.ruta, parte = excluded.parte, needs = excluded.needs, title = excluded.title, what = excluded.what, help_slugs = excluded.help_slugs, words = excluded.words, sort = excluded.sort, updated_at = now();
commit;
