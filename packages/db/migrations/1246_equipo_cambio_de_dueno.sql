-- 1246 · Equipo · S-71 (docs/diseno/plan/carril-equipo.md, E-2 regla 9) · Cuando un negocio cambia de dueño, quien llega dice qué puede hacer cada persona.
-- Un disparador sobre businesses.owner_user_id: vale para la transferencia, el reclamo aprobado, la unión y lo que venga, sin que cada camino se tenga que acordar.
--   · las invitaciones sin aceptar se cancelan (primero: la que se acepte en ese instante cae en el paso siguiente);
--   · las partes del panel de los demás quedan vacías (también las de quien tiene el panel quitado, que equipo_hoy no trae: aquí se escriben, no se decide quién entra); lo que abrían se guarda en partes_antes para que el dueño nuevo lo devuelva con un toque.
-- Sus citas, su ficha pública y su silla rentada no se tocan. El aviso a cada persona sale del barrido (lib/equipo-cambio-dueno.ts).
-- compatible: solo agrega dos columnas que pueden ir vacías, un disparador y una plantilla; la app de antes no las usa.
begin;
set local lock_timeout = '5s';
alter table business_members add column if not exists partes_antes text[];
alter table business_members add column if not exists partes_antes_at timestamptz;
comment on column business_members.partes_antes is 'Lo que abría del panel antes de que el negocio cambiara de dueño (1246): el dueño nuevo decide si se lo devuelve.';
comment on column business_members.partes_antes_at is 'Cuándo se le vació el panel por el cambio de dueño (1246). El aviso a la persona sale de aquí, una vez.';

create or replace function equipo_cambio_de_dueno() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update business_members set status = 'removed', removed_reason = 'transfer', removed_at = now(), panel_access = '{}', invite_code = null, updated_at = now()
   where business_id = new.id and status = 'invited' and user_id is distinct from new.owner_user_id;
  with v as (select id, panel_access as antes from business_members
              where business_id = new.id and status = 'active' and kind <> 'owner' and user_id is distinct from new.owner_user_id and panel_access <> '{}' order by id for update),
       q as (update business_members m set panel_access = '{}', panel_said_at = null, partes_antes = v.antes, partes_antes_at = now(), updated_at = now() from v where m.id = v.id returning m.id, v.antes)
  insert into audit_entries (actor_kind, action, target_kind, target_id, city_id, after, meta)
    select 'system', 'panel.equipo_permisos', 'business', new.id, new.city_id, jsonb_build_object('antes', to_jsonb(q.antes), 'partes', '[]'::jsonb), jsonb_build_object('member', q.id, 'causa', 'cambio_de_dueno') from q;
  -- Lo que abría con un dueño de antes del anterior ya no se ofrece.
  update business_members set partes_antes = null, partes_antes_at = null where business_id = new.id and partes_antes is not null and partes_antes_at < now();
  return null;
end $$;
revoke execute on function equipo_cambio_de_dueno() from public;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('equipo_dueno_nuevo', 'tx', null, false, 'nunca', true, false, 'cliente', '{"es": "{negocio} cambió de dueño", "en": "{negocio} has a new owner"}', '{"es": "Sigues en el equipo. El dueño nuevo te dirá qué puedes hacer en el panel.", "en": "You are still on the team. The new owner will set what you can do in the dashboard."}')
  on conflict (key) do nothing;
drop trigger if exists businesses_cambio_de_dueno on businesses;
create trigger businesses_cambio_de_dueno after update of owner_user_id on businesses for each row
  when (new.owner_user_id is not null and new.owner_user_id is distinct from old.owner_user_id) execute function equipo_cambio_de_dueno();
select tolatino_privilegios();
commit;
