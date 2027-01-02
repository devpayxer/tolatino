-- 1517 · 1 ene 2027 · Comida, pasar a recoger (docs/diseno/plan/comida-ayuda-motor.md, reglas E1 a E6).
--   · pickup_switches: un pedido a domicilio que pasó a recoger, una vez y sin vuelta: el envío y la propina que ya no se pagan, y cómo se resolvieron. El pedido conserva sus montos (operations_totales_fijos).
--   · recoger_quita: lo que se le quita al total. Lo que nunca se cobró lo restan el cobro, el recibo, el panel y el cierre; lo ya cobrado lo explica su devolución.
--   · operations_ya_recoge: un pedido que pasó a recoger no vuelve a domicilio ni toma repartidor.
-- compatible: tabla y funciones nuevas; el disparador solo mira pedidos con su fila, que la app de antes no crea.
-- Vuelta atrás: apagar comida.pasar_a_recoger; lo que ya cambió se recoge. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists pickup_switches (
  operation_id   bigint primary key references operations (id),
  business_id    text not null references businesses (id),
  user_id        uuid references users (id),
  city_id        text not null references cities (id),
  delivery_cents integer not null constraint pickup_switches_envio check (delivery_cents >= 0),
  tip_cents      integer not null constraint pickup_switches_propina check (tip_cents >= 0),
  before_cents   integer not null,
  pays_cents     integer not null constraint pickup_switches_paga check (pays_cents > 0),
  how            text not null constraint pickup_switches_como check (how in ('retenido', 'cobrado', 'persona')),
  created_at     timestamptz not null default now(),
  constraint pickup_switches_cuenta check (pays_cents = before_cents - delivery_cents - tip_cents)
);
create index if not exists pickup_switches_persona_idx on pickup_switches (user_id);
create index if not exists pickup_switches_negocio_idx on pickup_switches (business_id, created_at desc);
create index if not exists pickup_switches_ciudad_idx on pickup_switches (city_id);

create or replace function pickup_switches_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations;
begin
  if tg_op = 'DELETE' then raise exception 'recoger: no se borra' using errcode = '23514', hint = 'recoger_fijo'; end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') and new.user_id is not null and fusion_en_curso(old.user_id, new.user_id) then return new; end if;
    -- El banco resultó haberlo cobrado entero: lo de más vuelve como devolución.
    if (to_jsonb(new) - 'how') = (to_jsonb(old) - 'how') and old.how = 'retenido' and new.how = 'cobrado' then return new; end if;
    raise exception 'recoger: lo anotado no se cambia' using errcode = '23514', hint = 'recoger_fijo';
  end if;
  select * into o from operations where id = new.operation_id;
  if o.id is null or o.kind <> 'order' or o.mode is distinct from 'delivery' or o.status not in ('pending', 'confirmed') or coalesce(o.stage, '') in ('on_the_way', 'delivered') or o.driver_id is not null or coalesce(o.alcohol, false) or o.mayoreo
     or exists (select 1 from operation_encargos e where e.operation_id = o.id) or exists (select 1 from operation_drive_splits s where s.operation_id = o.id)
     or exists (select 1 from drive_deliveries d where d.operation_id = o.id and (d.picked_up_at is not null or d.status not in ('cancelled', 'quote_rejected')))
     or exists (select 1 from delivery_codes k where k.operation_id = o.id and k.recogido_at is not null) then
    raise exception 'recoger: ese pedido no puede pasar a recoger' using errcode = '23514', hint = 'recoger_no'; end if;
  if o.business_id <> new.business_id or o.user_id is distinct from new.user_id or o.city_id <> new.city_id or o.delivery_cents <> new.delivery_cents or o.tip_cents <> new.tip_cents then
    raise exception 'recoger: no son los montos de ese pedido' using errcode = '23514', hint = 'recoger_ajeno'; end if;
  return new;
end $$;
drop trigger if exists pickup_switches_antes on pickup_switches;
create trigger pickup_switches_antes before insert or update or delete on pickup_switches for each row execute function pickup_switches_antes();

alter table pickup_switches enable row level security;
alter table pickup_switches force row level security;
drop policy if exists acceso on pickup_switches;
create policy acceso on pickup_switches to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

-- «nunca»: lo que no se cobró (se resta del total del pedido). «todo»: también lo que se cobró y vuelve (lo que ve quien pidió). Solo montos.
create or replace function recoger_quita(op bigint, que text default 'nunca', parte text default 'las_dos') returns integer
  language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case parte when 'envio' then s.delivery_cents when 'propina' then s.tip_cents else s.delivery_cents + s.tip_cents end
                     from pickup_switches s where s.operation_id = op and (que = 'todo' or s.how <> 'cobrado')), 0)
$$;

create or replace function operations_ya_recoge() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from pickup_switches s where s.operation_id = new.id) then
    raise exception 'recoger: este pedido ya se recoge' using errcode = '23514', hint = 'recoger_sin_vuelta'; end if;
  return new;
end $$;
drop trigger if exists operations_ya_recoge on operations;
create trigger operations_ya_recoge before update of mode, driver_id on operations for each row
  when (new.kind = 'order' and ((new.mode = 'delivery' and old.mode is distinct from 'delivery') or (new.driver_id is not null and new.driver_id is distinct from old.driver_id and new.mode is distinct from 'delivery')))
  execute function operations_ya_recoge();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('biz_recoge', 'biz', '{"es":"Ahora lo recogen","en":"Now it’s a pickup"}', '{"es":"El pedido #{num} ya no es a domicilio: {cliente} pasa a recogerlo. {dinero}","en":"Order #{num} is no longer a delivery: {cliente} will pick it up. {dinero}"}')) v (key, grp, title, body)
  join notif_templates t on t.key = 'biz_help'
on conflict (key) do nothing;

revoke execute on function recoger_quita(bigint, text, text) from public;
grant execute on function recoger_quita(bigint, text, text) to tolatino_app;
revoke execute on function pickup_switches_antes() from public;
revoke execute on function operations_ya_recoge() from public;
select tolatino_privilegios();
commit;
