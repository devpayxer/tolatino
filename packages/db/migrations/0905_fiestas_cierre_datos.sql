-- 0905 · 24 dic · Fiestas FI-1a, P4 (docs/diseno/plan/fiestas-fi1a.md; decisión GO) · Lo personal de una fiesta se borra solo a los 30 días de su fecha, termine como termine
--   (también la que nunca se cerró), salvo que tenga una ayuda, un caso de soporte o una disputa abierta: esas esperan a que se decidan.
--   Sale: la nota del cliente, la calle y la llave de su dirección guardada, el motivo escrito a mano y la dirección de internet. Queda: qué se pidió, cuándo, cuánto y quién canceló.
--   Los cuatro viven en un solo sitio (operations): ni la línea de tiempo, ni el acuerdo aceptado, ni los avisos los copian (los tres avisos de abajo dejan de llevar el motivo: se lee en la app).
--   La auditoría del equipo sí guarda el motivo que el equipo escribió: es su registro, de solo inserción. Lo corre el barrido (lib/datos/retener.ts › retenerFiestas).
-- compatible: tres textos de aviso (la app anterior manda el motivo y el aviso ya no lo pone), una clave y una función; la app anterior no las usa. Vuelta atrás: puede quedarse; apagarla es quitar la llamada del barrido. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('retener_fiesta_dias', 7, 365, 30, '{"es":"días","en":"days"}', 'retencion', '{"es":"Fiestas · dirección, notas y motivos","en":"Parties · address, notes and reasons"}',
    '{"es":"Días después de la fecha de la fiesta. Se borran la calle, la nota, el motivo escrito y la dirección de internet; quedan la fecha, el dinero y quién canceló. Con una ayuda, un caso o una disputa abierta, espera.","en":"Days after the party date. The street, the note, the written reason and the internet address are deleted; the date, the money and who cancelled stay. With an open help request, case or dispute, it waits."}', 913)
on conflict (key) do nothing;

update notif_templates set body = '{"es":"{negocio} canceló tu fecha del {dia}. {dinero} El motivo está en la app.","en":"{negocio} cancelled your date on {dia}. {dinero} The reason is in the app."}'::jsonb
 where key = 'fiesta_biz_cx' and body::text like '%{motivo}%';
update notif_templates set body = '{"es":"El equipo de To''Latino canceló tu fiesta del {dia} con {negocio}. {dinero} El motivo está en la app.","en":"The To''Latino team cancelled your party on {dia} with {negocio}. {dinero} The reason is in the app."}'::jsonb
 where key = 'fiesta_eq_cx' and body::text like '%{motivo}%';
update notif_templates set body = '{"es":"El equipo de To''Latino canceló la fiesta de {cliente} del {dia}.{dinero}","en":"The To''Latino team cancelled the party for {cliente} on {dia}.{dinero}"}'::jsonb
 where key = 'biz_fiesta_eq_cx' and body::text like '%{motivo}%';

create or replace function fiestas_retener(lim integer default 500) returns integer language plpgsql set search_path = public, pg_temp as $$
declare n integer;
begin
  with x as (
    select o.id from operations o
     where o.kind = 'party' and not (o.details ? 'datosFuera') and o.scheduled_at < now() - make_interval(days => coalesce(cfg_int('retener_fiesta_dias'), 30))
       and not exists (select 1 from help_requests h where h.operation_id = o.id and h.status is distinct from 'resolved')
       -- Un caso unido a otro sigue abierto mientras lo esté el que quedó.
       and not exists (with recursive k as (select s.id, s.status, s.merged_into_id from support_cases s where s.operation_id = o.id
                                            union select s.id, s.status, s.merged_into_id from support_cases s join k on s.id = k.merged_into_id)
                       select 1 from k where k.status not in ('resolved', 'merged'))
       and not exists (select 1 from disputes d where d.operation_id = o.id and d.closed_at is null)
     order by o.scheduled_at limit lim for update of o skip locked),
  -- La dirección de la casa sale; la del salón del directorio o la del negocio es pública y se queda.
  u as (update operations o set customer_note = null,
          details = ((case when o.details->'donde'->>'k' = 'casa' then o.details #- '{donde,t}' #- '{donde,id}' else o.details end) - 'motivoNeg'::text - 'motivoEq'::text) #- '{terms,ip}' || '{"datosFuera": true}'::jsonb
        from x where o.id = x.id returning 1)
  select count(*) into n from u;
  return n;
end $$;
commit;
