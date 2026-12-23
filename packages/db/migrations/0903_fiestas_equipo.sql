-- 0903 · 23 dic · Fiestas FI-1a, P3 (docs/diseno/plan/fiestas-fi1a.md; decisión GO) · El equipo y los proveedores que cancelan (lib/fiestas-equipo.ts, lib/fiestas-vigilar.ts).
--   La cola «fcancela»: un negocio que cancela o no llega a fiestas ya confirmadas (dos o más en 90 días), o que cancela una a menos de 14 días de la fecha.
--   fiesta_settings.baja_hasta: derivado; mientras dura, el negocio sale más abajo en la lista de Fiestas. Lo escribe solo lib/fiestas-vigilar.ts.
-- compatible: columna, claves y valores nuevos; el check de queue_items solo SUMA un valor. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'ampliar_check: no existe el check % de %', nombre, t; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;
do $$ begin perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['fcancela']); end $$;

insert into queue_roles (queue, role, allowed) select 'fcancela', r.key, r.key = any ('{admin,soporte,ciudad,lectura}'::text[]) from staff_roles r on conflict (queue, role) do nothing;

alter table fiesta_settings add column if not exists baja_hasta timestamptz;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('fiesta_cancelan_n', 1, 10, 2, '{"es":"fiestas","en":"parties"}', 'negocios', '{"es":"Fiestas · cuántas canceladas avisan","en":"Parties · how many cancellations flag"}',
    '{"es":"Fiestas confirmadas que un negocio cancela, o a las que no llega, para bajar en la lista y que el equipo lo vea.","en":"Confirmed parties a business cancels, or does not show up to, before it drops in the list and the team sees it."}', 91),
  ('fiesta_cancelan_dias', 30, 365, 90, '{"es":"días","en":"days"}', 'negocios', '{"es":"Fiestas · en cuántos días se cuentan","en":"Parties · days they are counted over"}',
    '{"es":"El período en que se cuentan esas fiestas. Al pasar, el negocio vuelve a su lugar solo.","en":"The period those parties are counted over. When it passes, the business goes back to its place."}', 92),
  ('fiesta_cancela_cerca_dias', 1, 60, 14, '{"es":"días","en":"days"}', 'negocios', '{"es":"Fiestas · cancelada muy cerca","en":"Parties · cancelled too close"}',
    '{"es":"Si el negocio cancela una fiesta confirmada con menos días que estos, el equipo recibe el aviso para ayudar a esa familia.","en":"If the business cancels a confirmed party with fewer days than this left, the team is told so it can help that family."}', 93),
  ('cola_sla_fcancela', 1, 240, 24, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Fiestas canceladas (fcancela)","en":"Deadline · Cancelled parties (fcancela)"}', null, 1136)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('fiesta_eq_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu fiesta quedó cancelada","en":"Your party was cancelled"}',
    '{"es":"El equipo de To''Latino canceló tu fiesta del {dia} con {negocio}: «{motivo}». {dinero}","en":"The To''Latino team cancelled your party on {dia} with {negocio}: “{motivo}”. {dinero}"}'),
  ('biz_fiesta_eq_cx', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"El equipo canceló una fiesta","en":"The team cancelled a party"}',
    '{"es":"El equipo de To''Latino canceló la fiesta de {cliente} del {dia}: «{motivo}».{dinero}","en":"The To''Latino team cancelled the party for {cliente} on {dia}: “{motivo}”.{dinero}"}')
on conflict (key) do nothing;
commit;
