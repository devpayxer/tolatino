-- 1087 · 24 dic · Doctores (DO-3; decisión 6 del fundador): el equipo suspende un consultorio por su licencia o por la seguridad de sus pacientes (lib/salud-parada.ts).
-- La marca del negocio: con ella, sus citas por venir no se cumplen (se cancelan). Se quita sola cuando el negocio vuelve a estar activo, por el camino que sea: una suspensión normal
-- que venga después no cancela nada. El aviso no dice el motivo, el consultorio ni el servicio, no se puede apagar y sale también de noche (como el de un evento cancelado).
--
-- compatible: una columna que la app anterior no usa, un disparador que solo la vacía y una plantilla nueva. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table businesses add column if not exists safety_stop_at timestamptz;
comment on column businesses.safety_stop_at is 'Suspendido por licencia o seguridad: sus citas por venir se cancelan. Null = no, o ya volvió.';

create or replace function businesses_parada_fuera() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.safety_stop_at := null;
  return new;
end $$;
drop trigger if exists businesses_parada_fuera on businesses;
create trigger businesses_parada_fuera before update of status on businesses for each row when (new.status = 'active' and old.safety_stop_at is not null) execute function businesses_parada_fuera();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sal_cita_parada', 'crit', null, true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita cambió","en":"Your appointment changed"}',
    '{"es":"Tu cita {dia} cambió. Ábrela para ver qué sigue.","en":"Your appointment {dia} changed. Open it to see what is next."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
