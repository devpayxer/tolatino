-- 1250 · Equipo E-6 (docs/diseno/plan/carril-equipo.md) · «Mis citas»: los avisos a quien atiende una cita y solo abre las suyas (la parte «own»).
--   cita_avisos_cola   la cita que cambió de estado, de persona o de hora y todavía no se miró (el barrido la saca; `v` cuenta los cambios para no perder el que entra a mitad);
--   cita_avisada       lo último que se le dijo a cada persona de esa cita. Así ningún camino que mueve una cita tiene que acordarse de avisar.
-- compatible: dos tablas nuevas, un disparador que no toca la cita y cuatro plantillas. La regla de biz_parte solo admite un valor más. Nadie recibe la parte «own» aquí.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists cita_avisos_cola (
  operation_id bigint primary key references operations (id) on delete cascade,
  v            integer not null default 1,
  intentos     integer not null default 0,
  desde        timestamptz not null default now(),
  nadie        boolean not null default false
);
create index if not exists cita_avisos_cola_desde_idx on cita_avisos_cola (intentos, desde);
comment on table cita_avisos_cola is 'Citas que cambiaron y cuyo aviso a quien las atiende falta (E-6). La vacía el barrido. nadie = quien la atiende marcó «No había nadie» y falta avisar al dueño.';

create table if not exists cita_avisada (
  operation_id bigint not null references operations (id) on delete cascade,
  user_id      uuid not null references users (id) on delete cascade,
  member_id    uuid not null references business_members (id) on delete cascade,
  hora         timestamptz not null,
  primary key (operation_id, user_id)
);
create index if not exists cita_avisada_user_idx on cita_avisada (user_id);
create index if not exists cita_avisada_member_idx on cita_avisada (member_id);
comment on table cita_avisada is 'La hora de la cita que esa persona ya sabe que atiende (E-6).';

create or replace function cita_de_quien_atiende() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Ya la atendía antes de este cambio y no hay otro pendiente: eso ya lo sabe (también quien recibió «Mis citas» con citas confirmadas de antes).
  if tg_op = 'UPDATE' and old.status = 'confirmed' and old.member_id is not null and not exists (select 1 from cita_avisos_cola q where q.operation_id = new.id) then
    insert into cita_avisada (operation_id, user_id, member_id, hora)
      select old.id, e.user_id, e.member_id, old.scheduled_at from equipo_hoy e where e.member_id = old.member_id and 'own' = any(e.partes)
    on conflict do nothing;
  end if;
  -- Si ya hay uno pendiente, este cambio cuenta: puede estar saliendo ahora mismo.
  if exists (select 1 from cita_avisos_cola q where q.operation_id = new.id) or exists (select 1 from cita_avisada a where a.operation_id = new.id) or exists (select 1 from equipo_hoy e where e.member_id = new.member_id and 'own' = any(e.partes)) then
    insert into cita_avisos_cola (operation_id) values (new.id) on conflict (operation_id) do update set v = cita_avisos_cola.v + 1;
  end if;
  return null;
end $$;
revoke execute on function cita_de_quien_atiende() from public;
drop trigger if exists operations_mis_citas_nace on operations;
create trigger operations_mis_citas_nace after insert on operations for each row
  when (new.kind = 'appointment' and new.status = 'confirmed' and new.member_id is not null) execute function cita_de_quien_atiende();
drop trigger if exists operations_mis_citas on operations;
create trigger operations_mis_citas after update of status, member_id, scheduled_at on operations for each row
  when (new.kind = 'appointment' and (old.status = 'confirmed' or new.status = 'confirmed')
    and (old.status is distinct from new.status or old.member_id is distinct from new.member_id or old.scheduled_at is distinct from new.scheduled_at)) execute function cita_de_quien_atiende();

alter table notif_templates drop constraint if exists notif_templates_biz_parte_check;
alter table notif_templates add constraint notif_templates_biz_parte_check check (biz_parte is null or biz_parte in ('page', 'ord', 'own', 'msg', 'cat', 'evt', 'dlv', 'pay', 'team'));
insert into notif_templates (key, grp, sms, sms_mode, push, push_private, app, biz_pref, biz_parte, title, body) values
  ('mi_cita_nueva', 'biz', false, 'nunca', true, false, 'negocio', 'citas', 'own', '{"es": "Tienes una cita", "en": "You have a booking"}', '{"es": "{dia} a las {hora}: {servicio}.", "en": "{dia} at {hora}: {servicio}."}'),
  ('mi_cita_hora', 'biz', false, 'nunca', true, false, 'negocio', 'citas', 'own', '{"es": "Cambió la hora de una cita", "en": "A booking changed time"}', '{"es": "Ahora es el {dia} a las {hora}: {servicio}.", "en": "It is now {dia} at {hora}: {servicio}."}'),
  ('mi_cita_fuera', 'biz', false, 'nunca', true, false, 'negocio', 'citas', 'own', '{"es": "Una cita salió de tu agenda", "en": "A booking left your schedule"}', '{"es": "La del {dia} a las {hora}. No tienes que hacer nada.", "en": "The one on {dia} at {hora}. You do not need to do anything."}'),
  ('biz_cita_nadie', 'biz', false, 'nunca', true, false, 'negocio', 'citas', 'ord', '{"es": "{nombre} marcó «No había nadie»", "en": "{nombre} marked “Nobody home”"}', '{"es": "Era la cita del {dia} a las {hora}. Ábrela para ver cómo quedó.", "en": "It was the booking on {dia} at {hora}. Open it to see how it ended."}')
on conflict (key) do nothing;

-- La guía de El Compa del panel conoce la sección.
alter table compa_panel_guide drop constraint if exists compa_panel_guide_parte_check;
alter table compa_panel_guide add constraint compa_panel_guide_parte_check check (parte in ('page', 'ord', 'own', 'msg', 'cat', 'evt', 'dlv', 'pay', 'team'));
insert into compa_panel_guide (code, ruta, parte, needs, title, what, help_slugs, words, sort) values
  ('citas', 'citas', 'own', 'always', '{"es":"Mis citas","en":"My bookings"}',
    '{"es":"Las citas que atiendes tú: hora, servicio y cliente, y marcar lo que va pasando. Sin precios; aceptar, mover o cancelar es de quien lleva Hoy y pedidos.","en":"The bookings you take: time, service and client, and marking what happens. No prices; accepting, moving or canceling belongs to whoever has Today and orders."}',
    '{panel-equipo-mis-citas}', '{mis citas,mi agenda,ya llego,voy en camino,no habia nadie,my bookings,my schedule,nobody home}', 25)
on conflict (code) do update set ruta = excluded.ruta, parte = excluded.parte, needs = excluded.needs, title = excluded.title, what = excluded.what,
  help_slugs = excluded.help_slugs, words = excluded.words, sort = excluded.sort;

select tolatino_privilegios();
commit;
