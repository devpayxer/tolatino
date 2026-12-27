-- 1417 · 27 dic (F-3) · Avisar a quienes pidieron en una venta con fecha. Motor: apps/web/lib/fogon-avisar.ts.
--   · fogon_avisos: lo que escribió el negocio y a quiénes (todos, un día, una hora, solo a domicilio). Solo se le pone cuándo salió; nada se borra. El tope por venta lo cuenta la base.
--   · Lo que se escribe al cancelar la venta va aquí también (al_cancelar) y no gasta tope.
-- compatible: tabla nueva. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create table if not exists fogon_avisos (
  id           bigint generated always as identity primary key,
  fogon_id     bigint not null references fogones(id),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  dia_id       bigint references fogon_dias(id),
  hora_id      bigint references fogon_horas(id),
  domicilio    boolean not null default false,
  al_cancelar  boolean not null default false,
  texto        text not null check (char_length(texto) between 5 and 160),
  created_by   uuid not null references users(id),
  created_at   timestamptz not null default now(),
  enviado_at   timestamptz
);
create index if not exists fogon_avisos_venta_idx on fogon_avisos (fogon_id, id desc);
create index if not exists fogon_avisos_por_enviar_idx on fogon_avisos (id) where enviado_at is null;
alter table fogon_avisos enable row level security; alter table fogon_avisos force row level security;
drop policy if exists acceso on fogon_avisos;
create policy acceso on fogon_avisos to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('fogon_aviso_max', 1, 20, 5, '{"es":"avisos","en":"messages"}', 'negocios', '{"es":"Fogón: avisos por venta","en":"Fogón: messages per sale"}',
    '{"es":"Cuántos avisos manda un negocio a quienes pidieron en una misma venta (en la app y al teléfono; nunca mensaje de texto).","en":"How many messages a business sends to those who ordered in one sale (in the app and push; never text)."}', true, null, null, 2410)
on conflict (key) do nothing;
create or replace function fogon_avisos_antes() returns trigger language plpgsql as $$
declare f fogones;
begin
  if tg_op = 'DELETE' then raise exception 'fogon_avisos: nada se borra'; end if;
  if tg_op = 'UPDATE' then
    if old.enviado_at is not null or new.enviado_at is null or (to_jsonb(new) - 'enviado_at') is distinct from (to_jsonb(old) - 'enviado_at') then raise exception 'fogon_avisos: un aviso no cambia'; end if;
    return new;
  end if;
  select * into f from fogones where id = new.fogon_id for no key update; -- de a uno por venta: dos a la vez no pasan del tope
  if not found or f.business_id <> new.business_id then raise exception 'fogon_avisos: esa venta no es de ese negocio'; end if;
  if new.dia_id is not null and not exists (select 1 from fogon_dias d where d.id = new.dia_id and d.fogon_id = f.id)
     or new.hora_id is not null and not exists (select 1 from fogon_horas h where h.id = new.hora_id and h.fogon_id = f.id and h.dia_id = new.dia_id) then raise exception 'fogon_avisos: ese día no es de esa venta'; end if;
  if not new.al_cancelar and (select count(*) from fogon_avisos a where a.fogon_id = f.id and not a.al_cancelar) >= cfg_int('fogon_aviso_max') then
    raise exception 'fogon_aviso_max: hasta % avisos por venta', cfg_int('fogon_aviso_max') using hint = 'fogon_aviso_max', detail = cfg_int('fogon_aviso_max')::text;
  end if;
  new.city_id := f.city_id; new.created_at := now(); new.enviado_at := null;
  return new;
end $$;
drop trigger if exists fogon_avisos_antes on fogon_avisos;
create trigger fogon_avisos_antes before insert or update or delete on fogon_avisos for each row execute function fogon_avisos_antes();
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, t.pref, false, 'nunca', t.push, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('fog_aviso', 'tx', '{"es":"{negocio}","en":"{negocio}"}', '{"es":"Sobre tu pedido: {texto}","en":"About your order: {texto}"}')) v (key, grp, title, body) join notif_templates t on t.key = 'ape_hora'
on conflict (key) do nothing;
-- Los disparadores de las tablas con RLS corren como su dueño: miran la tabla entera, no solo lo de quien escribe.
alter function fogon_avisos_antes() security definer set search_path = public, pg_temp;
alter function fogon_enlaces_antes() security definer set search_path = public, pg_temp;
revoke execute on function fogon_avisos_antes(), fogon_enlaces_antes() from public;
select tolatino_privilegios();
commit;
