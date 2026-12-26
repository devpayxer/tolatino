-- 1404 · 26 dic (F-2, LG) · Pedido a mano: el negocio lo arma, la cantidad queda apartada y quien recibe el enlace lo paga con su cuenta. Motor: apps/web/lib/fogon-enlace.ts.
--   · El enlace se guarda como huella (sha256): quien lea la base no puede usarlo. Sirve para una cuenta, la primera que lo toma, y vence con su apartado.
-- compatible: tabla nueva. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create table if not exists fogon_enlaces (
  id           bigint generated always as identity primary key,
  apartado_id  uuid not null unique references fogon_apartados(id),
  fogon_id     bigint not null references fogones(id),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  huella       text not null unique check (huella ~ '^[0-9a-f]{64}$'),
  para         text check (char_length(para) between 1 and 60), -- cómo lo llama el negocio; solo lo ve el negocio
  created_by   uuid not null references users(id),
  tomado_at    timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists fogon_enlaces_venta_idx on fogon_enlaces (fogon_id, id desc);
create index if not exists fogon_enlaces_para_idx on fogon_enlaces (created_at) where para is not null;
alter table fogon_enlaces enable row level security; alter table fogon_enlaces force row level security;
drop policy if exists acceso on fogon_enlaces;
create policy acceso on fogon_enlaces to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
create or replace function fogon_enlaces_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'fogon_enlaces: nada se borra'; end if;
  if (new.apartado_id, new.fogon_id, new.business_id, new.huella, new.created_by) is distinct from (old.apartado_id, old.fogon_id, old.business_id, old.huella, old.created_by) or old.tomado_at is not null and new.tomado_at is distinct from old.tomado_at or new.para is not null and new.para is distinct from old.para then
    raise exception 'fogon_enlaces: el enlace no cambia';
  end if;
  return new;
end $$;
drop trigger if exists fogon_enlaces_antes on fogon_enlaces;
create trigger fogon_enlaces_antes before update or delete on fogon_enlaces for each row execute function fogon_enlaces_antes();
-- Lo toma la primera cuenta que llega. 'mio' si ya era suyo.
create or replace function fogon_tomar(p_huella text, p_user uuid, out r text, out ap uuid) language plpgsql security definer set search_path = public, pg_temp as $$
declare a fogon_apartados;
begin
  perform acceso_exigir_persona(p_user, 'fogon_tomar');
  select apartado_id into ap from fogon_enlaces where huella = p_huella;
  if ap is null then r := 'no'; return; end if;
  perform pg_advisory_xact_lock(hashtextextended('fogon:' || (select fogon_id from fogon_apartados where id = ap) || ':' || p_user, 0));
  ap := fogon_actual(ap); -- si ya lo tomó y le cambió la hora, el de ahora
  select * into a from fogon_apartados where id = ap for update;
  if a.user_id = p_user then r := case when a.status = 'converted' then 'pagado' when a.status = 'held' and a.expires_at > clock_timestamp() then 'mio' else 'vencido' end; return; end if;
  if a.user_id is not null then r := 'otro'; ap := null; return; end if;
  if a.status <> 'held' or a.expires_at <= clock_timestamp() or not exists (select 1 from fogones f where f.id = a.fogon_id and f.estado in ('programada', 'cerrada')) then r := 'vencido'; ap := null; return; end if;
  if exists (select 1 from fogon_apartados x where x.fogon_id = a.fogon_id and x.user_id = p_user and x.status = 'held') then r := 'carrito'; ap := null; return; end if;
  -- El tope por persona no se mira aquí: el negocio decide lo que arma a mano.
  update fogon_apartados set user_id = p_user where id = a.id;
  update fogon_enlaces set tomado_at = now() where huella = p_huella;
  r := 'mio';
end $$;
revoke execute on function fogon_tomar(text, uuid) from public;
grant execute on function fogon_tomar(text, uuid) to tolatino_app;
select tolatino_privilegios();
commit;
