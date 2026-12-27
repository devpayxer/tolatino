-- 0693 · 24 dic (Seguridad · S-86) · Renta: el día en que de verdad volvió, los días tarde y el daño.
--   · «Ya la devolví» (said_*): lo dice quien la rentó, con foto, una vez; el negocio dice qué día la recibió (received_on).
--   · Los días tarde se PIDEN (late_asked_cents, late_status) y se cobran solo con la respuesta de quien la rentó, pasado su plazo (24 h de su aviso y 6 h de su recordatorio, late_reminded_at), o con la decisión del equipo.
--     late_cents es lo aprobado. gap_cents: la diferencia entre los dos días, que decide el equipo.
--   · review_at: una renta que sigue fuera y la cierra el equipo («No me la han devuelto» o 48 h sin contestar). lost_at: el equipo la cerró sin que volviera.
--   · settle_cents: lo que se cobra al cerrar, fijado una vez antes de llamar a la pasarela. hold_lost_at: la retención del depósito ya no está.
--   · damage_timeout_at: el daño pasó al equipo por silencio (las de antes sin su «no» se rellenan). damage_decided_cents: lo aprobado del daño.
-- compatible: todo es nuevo y con su valor de fábrica; el código de antes escribe late_cents con late_status vacío, que sigue valiendo (se cierra como siempre).
-- Vuelta atrás: drop de las columnas nuevas y volver a crear rentals_panel_vivo_cambia (0568) y media_foto_puesta (0692), con el código de antes. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table rentals
  add column if not exists said_at timestamptz,
  add column if not exists said_on date,
  add column if not exists said_photo uuid references media(id),
  add column if not exists said_miles integer,
  add column if not exists said_denied_at timestamptz,
  add column if not exists said_reminded_at timestamptz,
  add column if not exists review_at timestamptz,
  add column if not exists received_on date,
  add column if not exists lost_at timestamptz,
  add column if not exists late_asked_cents integer not null default 0,
  add column if not exists late_status text,
  add column if not exists late_asked_at timestamptz,
  add column if not exists late_answer_by text,
  add column if not exists late_reminded_at timestamptz,
  add column if not exists gap_cents integer not null default 0,
  add column if not exists gap_decided_cents integer,
  add column if not exists damage_timeout_at timestamptz,
  add column if not exists damage_reminded_at timestamptz,
  add column if not exists damage_decided_cents integer,
  add column if not exists settle_cents integer,
  add column if not exists hold_lost_at timestamptz;

alter table rentals drop constraint if exists rentals_damage_status_check;
alter table rentals add constraint rentals_damage_status_check check (damage_status in ('asked', 'accepted', 'disputed', 'charged', 'waived', 'failed'));
alter table rentals drop constraint if exists rentals_dicho_check;
alter table rentals add constraint rentals_dicho_check check ((said_at is null) = (said_on is null) and (said_at is null) = (said_photo is null) and (said_at is not null or (said_miles is null and said_denied_at is null)) and said_miles between 0 and 2000000);
alter table rentals drop constraint if exists rentals_tarde_check;
alter table rentals add constraint rentals_tarde_check check (late_asked_cents >= 0 and late_status in ('asked', 'accepted', 'disputed', 'charged', 'waived', 'failed') and (late_status is null) = (late_asked_cents = 0)
  and (late_status is null or late_cents <= late_asked_cents) and late_answer_by in ('user', 'silence', 'admin'));
alter table rentals drop constraint if exists rentals_diferencia_check;
alter table rentals add constraint rentals_diferencia_check check (gap_cents >= 0 and gap_decided_cents between 0 and gap_cents);
alter table rentals drop constraint if exists rentals_dano_decidido_check;
alter table rentals add constraint rentals_dano_decidido_check check (damage_decided_cents between 0 and damage_cents);
alter table rentals drop constraint if exists rentals_cierre_check;
alter table rentals add constraint rentals_cierre_check check (settle_cents >= 0);

create index if not exists rentals_tarde_pide_idx on rentals (back_at) where late_status = 'asked';
create index if not exists rentals_tarde_ok_idx on rentals (back_at) where late_status = 'accepted';
create index if not exists rentals_dicho_idx on rentals (said_at) where said_at is not null and status = 'out' and review_at is null;
create index if not exists rentals_dicho_foto_idx on rentals (said_photo) where said_photo is not null;

-- Los daños que ya estaban con el equipo sin que quien la rentó dijera que no: pasaron por silencio.
update rentals r set damage_timeout_at = coalesce(r.damage_asked_at + interval '72 hours', r.updated_at)
 where r.damage_status = 'disputed' and r.damage_timeout_at is null
   and not exists (select 1 from operation_events e where e.operation_id = r.operation_id and e.kind = 'damage_disputed');

-- La foto de «Ya la devolví» tampoco cambia de dueño (0692).
create or replace function media_foto_puesta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.owner_kind in ('line', 'estimate_line') or exists (select 1 from rentals r where r.damage_photo = old.id or r.said_photo = old.id) or foto_de_un_puesto(old.id) then
    raise exception 'foto: ya está puesta en otra cosa' using errcode = '23514', hint = 'foto_puesta';
  end if;
  return new;
end $$;
revoke execute on function media_foto_puesta() from public;

-- El panel en vivo (0568) también cuando la persona dice que la devolvió, contesta o el equipo decide.
drop trigger if exists rentals_panel_vivo_cambia on rentals;
create trigger rentals_panel_vivo_cambia after update on rentals for each row
  when (old.status is distinct from new.status or old.due_on is distinct from new.due_on or old.damage_status is distinct from new.damage_status or old.card_failed is distinct from new.card_failed
     or old.said_at is distinct from new.said_at or old.review_at is distinct from new.review_at or old.late_status is distinct from new.late_status or old.gap_decided_cents is distinct from new.gap_decided_cents
     or old.hold_lost_at is distinct from new.hold_lost_at)
  execute function operacion_hija_panel_vivo();

update notif_templates set body = '{"es":"{articulo} se tenía que devolver el {dia}. Cada día tarde cuesta {monto}: al devolverla ves la cuenta y tienes al menos 24 horas para decir si no estás de acuerdo.","en":"{articulo} was due on {dia}. Each late day costs {monto}: when you return it you see the bill and have at least 24 hours to say if you disagree."}'
 where key = 'renta_tarde' and edited_by is null;
-- La que el equipo editó no se toca: se dice aquí y queda en LAUNCH-CHECKLIST para que el equipo la revise.
do $$ begin
  if exists (select 1 from notif_templates where key = 'renta_tarde' and edited_by is not null) then
    raise notice '0693: la plantilla renta_tarde la editó el equipo y no se cambió; revisar que diga la cuenta y el plazo de los días tarde';
  end if;
end $$;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('renta_tarde_pide', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"La cuenta de los días tarde","en":"The bill for the late days"}',
   '{"es":"{articulo}: {negocio} pide {monto} por {dias} tarde. Mira la cuenta: tienes hasta {hasta} para decir si no estás de acuerdo; si no contestas, queda aceptada y se cobra.","en":"{articulo}: {negocio} asks for {monto} for {dias} late. See the bill: you have until {hasta} to say if you disagree; if you do not answer, it counts as accepted and is charged."}'),
  ('renta_recuerda', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Falta tu respuesta","en":"Your answer is missing"}', '{"es":"{articulo}: {que}","en":"{articulo}: {que}"}'),
  ('renta_revisa', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Lo revisa To''Latino","en":"To''Latino is reviewing it"}', '{"es":"{articulo}: {que}","en":"{articulo}: {que}"}')
on conflict (key) do update set body = excluded.body where notif_templates.edited_by is null;

select tolatino_privilegios();
commit;
