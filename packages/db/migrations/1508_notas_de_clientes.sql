-- 1508 · 31 dic 2026 · C-12 (docs/diseno/plan/comida-parte-4.md, reglas N1 y N2). La nota del equipo sobre un cliente («le gusta sin cilantro»).
--   · Una por cliente y negocio, de hasta 300 letras. Dato personal: la lee y la escribe quien atiende pedidos en ESE negocio; el cliente no la ve en su página, sí en el archivo de sus datos; se borra con su cuenta.
--   · Solo de alguien que ya pidió ahí. Vacía = sin nota (el texto queda nulo; la fila, no se borra).
-- compatible: tabla nueva; nadie más la lee. El interruptor nace apagado.
-- Vuelta atrás: apagar el interruptor. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists cliente_notas (
  business_id text not null references businesses (id),
  user_id     uuid not null references users (id),
  city_id     text not null references cities (id),
  nota        text constraint cliente_notas_nota check (char_length(btrim(nota)) between 1 and 300),
  escrita_por uuid references users (id),
  updated_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index if not exists cliente_notas_persona on cliente_notas (user_id);
create index if not exists cliente_notas_ciudad on cliente_notas (city_id);
create index if not exists cliente_notas_quien on cliente_notas (escrita_por);

create or replace function cliente_notas_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.business_id <> old.business_id then raise exception 'nota: no cambia de negocio' using errcode = '23514', hint = 'nota_ajena'; end if;
    if new.user_id <> old.user_id then
      if fusion_en_curso(old.user_id, new.user_id) then return new; end if;
      raise exception 'nota: no cambia de persona' using errcode = '23514', hint = 'nota_ajena';
    end if;
    if coalesce(current_setting('tl.purga', true), '') = 'si' or (to_jsonb(new) - 'escrita_por') = (to_jsonb(old) - 'escrita_por') then return new; end if;
  end if;
  if new.escrita_por is null or not coalesce(atiende_pedidos(new.business_id, new.escrita_por), false) then raise exception 'nota: la escribe quien atiende pedidos ahí' using errcode = '23514', hint = 'nota_quien'; end if;
  if not exists (select 1 from operations o where o.business_id = new.business_id and o.user_id = new.user_id and o.kind = 'order' and o.status = 'done') then raise exception 'nota: solo de quien ya pidió ahí' using errcode = '23514', hint = 'nota_sin_pedido'; end if;
  if new.nota is not null then
    perform 1 from users u where u.id = new.user_id and u.purged_at is null for share; -- si se está borrando ahora, espera
    if not found then raise exception 'nota: esa cuenta ya se borró' using errcode = '23514', hint = 'nota_cuenta_borrada'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists cliente_notas_antes on cliente_notas;
create trigger cliente_notas_antes before insert or update on cliente_notas for each row execute function cliente_notas_antes();

alter table cliente_notas enable row level security;
alter table cliente_notas force row level security;
drop policy if exists acceso on cliente_notas;
create policy acceso on cliente_notas to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.clientes', false, true, 'C-12 · En Clientes de un negocio de Comida: cuánto y cada cuánto pide cada persona en ESE negocio, y una nota del equipo. Por ciudad.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
