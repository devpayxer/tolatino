-- 1027 · 23 dic · Iglesias, Ig-6: los dos avisos de un turno, al nivel reservado de S-36 (0816): sin el lugar, sin la comida, sin número; privados en la pantalla bloqueada y nunca por SMS.
--   · turno_hora: «Tu turno es a las 10». turno_cambio: «Tu turno cambió». Los dos abren «Mis turnos».
--   · notif_templates_turno_ok: nadie los vuelve SMS, ni les quita lo privado, desde el Super Admin.
--   · push_deliveries sigue siendo solo de inserción, con UNA excepción: las filas de esos dos avisos, dentro de aid_avisos_fuera (1026), se borran con el turno (dicen a qué teléfono fue).
-- compatible: plantillas nuevas que la app anterior no manda; el check solo mira esas dos; el disparador rechaza lo mismo que antes. Repetible.
-- Vuelta atrás: volver a crear push_deliveries_antes como en 0126.
begin;
set local lock_timeout = '5s';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('turno_hora', 'tx', 'cit', false, 'nunca', true, true, 'cliente', false, null, '{"es":"Tu turno es {hora}","en":"Your turn is {hora}"}', '{"es":"Míralo en «Mis turnos».","en":"See it in “My turns”."}'),
  ('turno_cambio', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{"es":"Tu turno cambió","en":"Your turn changed"}', '{"es":"Míralo en «Mis turnos».","en":"See it in “My turns”."}')
on conflict (key) do nothing;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'notif_templates_turno_ok') then
    alter table notif_templates add constraint notif_templates_turno_ok check (key not in ('turno_hora', 'turno_cambio') or (push_private and not sms and sms_mode = 'nunca' and not sms_enlace));
  end if;
end $$;

create or replace function push_deliveries_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.tpl in ('turno_hora', 'turno_cambio') and current_setting('tl.turno', true) = 'si' and current_user <> 'tolatino_app' then return old; end if;
  end if;
  if tg_op <> 'INSERT' then raise exception 'push_deliveries es solo de inserción'; end if;
  new.at := now();
  return new;
end $$;

select tolatino_privilegios();
commit;
