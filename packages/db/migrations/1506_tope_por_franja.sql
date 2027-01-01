-- 1506 · 31 dic 2026 · C-4b (docs/diseno/plan/comida-parte-4.md, reglas T1 y T2). Cuántos pedidos o platos saca la cocina cada 15 minutos.
--   · cocina_topes: el tope del negocio, por pedidos, por platos o por los dos. Vacío = sin tope.
--   · operation_franjas: en qué cuarto de hora tiene que estar listo cada pedido de hoy, y con cuántos platos. No se mueve: cambiar el tope no toca lo ya pedido (T2).
--   · La base cierra: al apuntar un pedido, con candado por negocio, la franja no pasa de su tope. Una franja vacía admite un pedido aunque él solo pase el tope de platos.
--   · Lo que va para otro día (encargos, Fogón, otro día, camión, semana) tiene sus propios topes y no cuenta aquí. Lo cancelado, rechazado o vencido deja su sitio.
-- compatible: tablas y funciones nuevas; la app anterior no las usa. El interruptor nace apagado.
-- Vuelta atrás: apagar el interruptor. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists cocina_topes (
  business_id text primary key references businesses (id),
  city_id     text not null references cities (id),
  pedidos     smallint constraint cocina_topes_pedidos check (pedidos between 1 and 200),
  platos      smallint constraint cocina_topes_platos check (platos between 1 and 1000),
  updated_at  timestamptz not null default now()
);
create index if not exists cocina_topes_ciudad on cocina_topes (city_id);
create table if not exists operation_franjas (
  operation_id bigint primary key references operations (id),
  business_id  text not null references businesses (id),
  franja       timestamptz not null constraint operation_franjas_cuarto check (extract(epoch from franja)::bigint % 900 = 0),
  platos       integer not null constraint operation_franjas_platos check (platos between 1 and 10000)
);
create index if not exists operation_franjas_idx on operation_franjas (business_id, franja);

create or replace function franjas_ocupadas(p_negocio text, p_desde timestamptz, p_hasta timestamptz) returns table (franja timestamptz, pedidos integer, platos integer) language sql stable set search_path = public, pg_temp as $$
  select f.franja, count(*)::int, sum(f.platos)::int from operation_franjas f join operations o on o.id = f.operation_id
   where f.business_id = p_negocio and f.franja between p_desde and p_hasta and o.status not in ('cancelled', 'declined', 'expired') group by 1 $$;

create or replace function operation_franjas_antes() returns trigger language plpgsql as $$
declare t cocina_topes; n integer; p integer;
begin
  if tg_op = 'UPDATE' then raise exception 'franja: no se mueve' using errcode = '23514', hint = 'franja_fija'; end if;
  if not exists (select 1 from operations o where o.id = new.operation_id and o.business_id = new.business_id and o.kind = 'order') then raise exception 'franja: ese pedido no es de ese negocio' using errcode = '23514', hint = 'franja_ajena'; end if;
  perform pg_advisory_xact_lock(hashtextextended('franja:' || new.business_id, 0));
  select * into t from cocina_topes where business_id = new.business_id;
  if t.business_id is null then return new; end if;
  select f.pedidos, f.platos into n, p from franjas_ocupadas(new.business_id, new.franja, new.franja) f;
  if coalesce(n, 0) > 0 and (n + 1 > coalesce(t.pedidos, 32767) or p + new.platos > coalesce(t.platos, 2147483647 - new.platos)) then raise exception 'franja: llena' using errcode = '23514', hint = 'franja_llena'; end if;
  return new;
end $$;
drop trigger if exists operation_franjas_antes on operation_franjas;
create trigger operation_franjas_antes before insert or update on operation_franjas for each row execute function operation_franjas_antes();

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.tope_franja', false, true, 'C-4b · Tope de pedidos o de platos cada 15 minutos, para negocios de Comida con Pro. Lleno: el cliente ve la primera hora con sitio. Por ciudad.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
