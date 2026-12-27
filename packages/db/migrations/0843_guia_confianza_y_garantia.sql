-- 23 dic (Hogar H-3) · La guía del panel de El Compa conoce «Confianza y garantía» (Tu página, solo Servicios del Hogar): needs = 'home' (lib/compa/contexto-panel.ts › aplica).
begin;
alter table compa_panel_guide drop constraint if exists compa_panel_guide_needs_check;
alter table compa_panel_guide add constraint compa_panel_guide_needs_check check (needs in ('always', 'sells', 'events', 'delivery', 'licenses', 'home')) not valid;
alter table compa_panel_guide validate constraint compa_panel_guide_needs_check;
insert into compa_panel_guide (code, ruta, parte, needs, title, what, help_slugs, words, sort) values
  ('pagina/conf', 'pagina/conf', 'page', 'home', '{"es":"Confianza y garantía","en":"Trust and warranty"}',
    '{"es":"La garantía de tu trabajo (cuánto dura, qué cubre y qué no) y lo que declaras: seguro, fianza, licencias y antecedentes.","en":"Your work warranty (how long it lasts, what it covers and what it does not) and what you declare: insurance, bond, licenses and background checks."}',
    '{panel-confianza-y-garantia}', '{garantia,confianza,seguro,fianza,declarar,declarado,licencia,antecedentes,warranty,trust,insurance,bond,declare,background check}', 44)
on conflict (code) do update set ruta = excluded.ruta, parte = excluded.parte, needs = excluded.needs, title = excluded.title, what = excluded.what,
  help_slugs = excluded.help_slugs, words = excluded.words, sort = excluded.sort, updated_at = now();
commit;
