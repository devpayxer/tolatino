-- 1245 · Equipo E-4 (docs/diseno/plan/carril-equipo.md) · NADA QUEDA A NOMBRE DE QUIEN YA NO ESTÁ.
-- Antes, al quitar a alguien (o al salir por un reclamo, una unión o una cuenta borrada) sus citas confirmadas seguían a su nombre y nadie lo decía. Desde aquí, en la base:
--   cita_relevos            cada vez que una cita viva cambia de persona o queda por asignar: de quién era, a quién pasó, por qué, si hay que devolver lo cobrado por su silla y si
--                           ya se le dijo al cliente. El aviso y la devolución salen de aquí: ninguna vía se los salta.
--   equipo_suelta_lo_suyo   al pasar a «removed», venga de donde venga: sus citas vivas quedan por asignar, sus propuestas de hora abiertas se cierran y sus conversaciones se sueltan.
--   equipo_panel_vivo       los paneles abiertos se enteran en el momento de que cambió el equipo.
--   cita_con_quien_esta     una cita viva no se pone a nombre de quien no está activo en ese negocio, ni se confirma con alguien que ya no está.
-- compatible: solo agrega. La app de antes no pone citas a nombre de quien no está (elige entre los activos), y lee una cita sin persona como hoy lee las que no tienen.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists cita_relevos (
  id bigint generated always as identity primary key,
  operation_id bigint not null references operations(id),
  business_id text not null references businesses(id),
  city_id text not null references cities(id),
  de_member uuid references business_members(id),
  a_member uuid references business_members(id),
  causa text not null check (causa in ('quitada', 'salio', 'reclamo', 'union', 'cuenta_borrada', 'traspaso', 'pasada', 'asignada', 'soltada')),
  devolver boolean not null default false,
  devuelta_at timestamptz,
  avisado_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table cita_relevos is 'Una cita viva cambió de persona o quedó por asignar (guardián nadaDeQuienSeFue). El aviso al cliente y la devolución de lo cobrado por una silla salen de aquí.';
create index if not exists cita_relevos_op_idx on cita_relevos (operation_id, id desc);
create index if not exists cita_relevos_pend_idx on cita_relevos (created_at) where avisado_at is null or (devolver and devuelta_at is null);

/* Las citas vivas de una persona: pendientes, con cambio propuesto o confirmadas sin terminar. */
create or replace function citas_vivas_de(p_member uuid) returns table (id bigint, number text, status text, detalle text, scheduled_at timestamptz, user_id uuid)
language sql stable as $$
  select o.id, o.number, o.status, coalesce(o.status_detail, ''), o.scheduled_at, o.user_id from operations o
   where o.member_id = p_member and o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') not in ('done', 'noshow');
$$;

/* Suelta lo de una persona que ya no está. Es solo un disparador (corre como el dueño de la base): nadie la llama a mano. */
create or replace function equipo_suelta_lo_suyo() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m business_members%rowtype := new; r record; v_causa text; v_silla boolean;
begin
  v_causa := case m.removed_reason when 'left' then case when m.user_id is null then 'cuenta_borrada' else 'salio' end when 'claim' then 'reclamo' when 'merged' then 'union' when 'transfer' then 'traspaso' else 'quitada' end;
  v_silla := m.kind = 'renter' and exists (select 1 from businesses b where b.id = m.business_id and b.svc_model = 'chair');
  for r in select o.id, o.city_id from citas_vivas_de(m.id) v join operations o on o.id = v.id order by o.id for update of o loop
    -- La que esperaba respuesta a otra hora vuelve a pendiente, a su hora: el negocio pone a alguien o dice que no puede.
    update operations o set member_id = null, updated_at = now(), status = case when o.status = 'change_proposed' then 'pending' else o.status end,
           respond_by = case when o.status = 'change_proposed' then greatest(o.respond_by, (select vence from plazo_cita(o.business_id, o.scheduled_at, o.sent_at))) else o.respond_by end where o.id = r.id;
    update change_proposals set status = 'declined', answered_at = now() where operation_id = r.id and kind = 'time' and status = 'open';
    insert into operation_events (operation_id, kind, actor, note) values (r.id, 'unassigned', 'system', jsonb_build_object('es', 'Quedó por asignar', 'en', 'Needs someone assigned'));
    insert into cita_relevos (operation_id, business_id, city_id, de_member, causa, devolver)
      values (r.id, m.business_id, r.city_id, m.id, v_causa,
              v_silla and exists (select 1 from payments p where p.operation_id = r.id and p.kind <> 'plan' and p.status in ('held', 'captured', 'partially_refunded')));
  end loop;
  -- Sus conversaciones, si no sigue en el equipo con otra fila.
  if m.user_id is not null and not exists (select 1 from business_members x where x.business_id = m.business_id and x.user_id = m.user_id and x.status = 'active') then
    update chat_threads set assigned_user_id = null where business_id = m.business_id and assigned_user_id = m.user_id;
  end if;
  return new;
end $$;
revoke execute on function equipo_suelta_lo_suyo() from public;
drop trigger if exists business_members_suelta on business_members;
create trigger business_members_suelta after update of status on business_members for each row when (new.status = 'removed' and old.status is distinct from 'removed') execute function equipo_suelta_lo_suyo();

/* Si cambia quién está en el equipo o qué puede hacer, los paneles abiertos de ese negocio lo saben en el momento: el de quien se fue se cierra (/api/panel/vivo vuelve a mirar el acceso). */
-- La de 0568, con un cambio: «equipo» sale aunque el interruptor del panel en vivo esté apagado (la puerta en vivo también lo escucha, para cerrar a quien ya no entra).
create or replace function panel_avisar(p_negocio text, p_parte text) returns void language plpgsql set search_path = public, pg_temp as $$
begin
  if p_negocio is null or p_parte is null then return; end if;
  if p_parte <> 'equipo' and not exists (select 1 from feature_flags f where f.key = 'panel.en_vivo' and f.enabled) then return; end if;
  if pg_notification_queue_usage() > 0.5 then return; end if;
  perform pg_notify('panel', p_negocio || '|' || p_parte);
end $$;
create or replace function equipo_panel_vivo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform panel_avisar(new.business_id, 'equipo');
  return null;
exception when others then
  raise warning 'panel en vivo: sin aviso (%)', sqlstate;
  return null;
end $$;
drop trigger if exists business_members_panel_vivo on business_members;
create trigger business_members_panel_vivo after update of status, panel_access, panel_off_at, hidden_by_admin on business_members for each row
  when (new.status is distinct from old.status or new.panel_access is distinct from old.panel_access or new.panel_off_at is distinct from old.panel_off_at or new.hidden_by_admin is distinct from old.hidden_by_admin) execute function equipo_panel_vivo();

/* Una cita viva, solo con quien está. Mira cuando se pone la persona o cuando la cita pasa a confirmada; lo demás de una cita vieja no se frena. */
create or replace function cita_con_quien_esta() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform 1 from business_members m where m.id = new.member_id and m.business_id = new.business_id and m.status = 'active' for share;
  if not found then raise exception using errcode = 'P0001', message = 'cita_sin_quien: esa persona ya no está en el equipo'; end if;
  return new;
end $$;

-- Quien ya se había ido con citas vivas a su nombre: lo mismo, una vez (repetir no hace nada).
drop trigger if exists business_members_suelta_ya on business_members;
create trigger business_members_suelta_ya after update of updated_at on business_members for each row when (new.status = 'removed' and old.status = 'removed') execute function equipo_suelta_lo_suyo();
update business_members m set updated_at = now() where m.status = 'removed' and exists (select 1 from citas_vivas_de(m.id));
drop trigger business_members_suelta_ya on business_members;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('cita_por_asignar', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', '{"es": "Va a cambiar quién te atiende", "en": "Someone else will see you"}', '{"es": "{negocio}: tu cita del {dia} a las {hora} sigue en pie. Te decimos quién te atiende en cuanto lo asignen.", "en": "{negocio}: your booking on {dia} at {hora} still stands. We will tell you who sees you once they assign it."}')
  on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('sal_cita_por_asignar', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', '{"es": "Tu cita tiene un cambio", "en": "Your appointment has a change"}', '{"es": "Tu cita del {dia} a las {hora} sigue en pie, pero va a cambiar quién te atiende. Detalles en la app.", "en": "Your {dia} appointment at {hora} still stands, but someone else will see you. Details in the app."}')
  on conflict (key) do nothing;
insert into notif_templates (key, grp, sms, sms_mode, push, push_private, app, biz_pref, biz_parte, title, body) values
  ('biz_equipo_salio', 'biz', false, 'nunca', true, false, 'negocio', 'equipo', 'team', '{"es": "{persona} salió de tu equipo", "en": "{persona} left your team"}', '{"es": "Citas por asignar: {citas}. Ábrelas en Hoy y ponles a alguien.", "en": "Bookings to assign: {citas}. Open them in Today and pick someone."}')
  on conflict (key) do nothing;
-- Lo de la tabla grande, al final.
drop trigger if exists operations_cita_quien on operations;
create trigger operations_cita_quien before insert or update of member_id, status on operations for each row
  when (new.kind = 'appointment' and new.member_id is not null and new.status in ('pending', 'change_proposed', 'confirmed')) execute function cita_con_quien_esta();
select tolatino_privilegios();
commit;
