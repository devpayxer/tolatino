-- 1170 · 23 dic · Seguridad · S-65. La llave de un cobro, un pedido o una devolución la da y la guarda el servidor.
--   · action_keys: una llave por persona, clase y sobre qué. Abierta hasta que la operación se hace (done, en su misma transacción) o se cambia por otra (no).
--     seen_at: la persona ya vio lo que hizo; mientras no, al volver a abrir se le enseña.
--   · amount_cents: el monto que la persona mandó (devoluciones y ajustes): la misma llave con otro monto no es lo mismo.
--   · RLS forzada como las demás tablas de la persona: cada quien sus llaves; el sistema, para la purga (packages/db/rls.json).
--   · Una sola abierta por persona, clase y sobre qué. Una cerrada no se vuelve a abrir. Se purga a los 30 días (lib/llave-servidor.ts › purgarLlaves).
--
-- compatible: tabla nueva que la app anterior no usa (su propia llave se sigue aceptando). Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists action_keys (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references users (id),
  kind      text not null check (kind in ('comida', 'mercado', 'apartado', 'pieza', 'renta', 'renta_dia', 'plan', 'mandao', 'viaje', 'viaje_precio', 'fiesta', 'cita', 'noche', 'evento_privado',
              'evento_privado_ok', 'inscripcion', 'devolucion_tx', 'devolucion_pedido', 'devolucion_caso', 'devolucion_tramo', 'cancelar_envio', 'ajuste_rep', 'reclamo_rep', 'patrocinio', 'patrocinio_evento')),
  subject   text not null check (subject ~ '^[A-Za-z0-9:_-]{1,120}$'),
  status    text not null default 'open' check (status in ('open', 'done', 'no')),
  result    text check (length(result) <= 60),
  ref       text check (ref ~ '^[a-z_]{1,40}:[0-9]{1,19}$'),
  amount_cents integer check (amount_cents > 0),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  seen_at   timestamptz,
  check ((status = 'open') = (closed_at is null)),
  check (seen_at is null or status = 'done')
);
create unique index if not exists action_keys_abierta_uq on action_keys (user_id, kind, subject) where status = 'open';
create index if not exists action_keys_sin_ver_idx on action_keys (user_id, kind, subject, closed_at desc) where status = 'done' and seen_at is null;
create index if not exists action_keys_dia_idx on action_keys (user_id, opened_at desc);
create index if not exists action_keys_vence_idx on action_keys (opened_at, id);

create or replace function action_keys_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if greatest(old.opened_at, coalesce(old.closed_at, old.opened_at)) > now() - interval '30 days' then raise exception 'llave: solo se purgan las de hace más de 30 días'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'open'; new.result := null; new.ref := null; new.amount_cents := null; new.opened_at := now(); new.closed_at := null; new.seen_at := null;
    return new;
  end if;
  if (new.id, new.user_id, new.kind, new.subject, new.opened_at) is distinct from (old.id, old.user_id, old.kind, old.subject, old.opened_at) then raise exception 'llave: no cambia'; end if;
  if old.status <> 'open' and (new.status, new.result, new.ref, new.amount_cents, new.closed_at) is distinct from (old.status, old.result, old.ref, old.amount_cents, old.closed_at) then raise exception 'llave: ya se cerró'; end if;
  if old.seen_at is not null and new.seen_at is distinct from old.seen_at then raise exception 'llave: ya se vio'; end if;
  if old.status = 'open' and new.status <> 'open' then new.closed_at := now(); end if;
  return new;
end $$;
drop trigger if exists action_keys_antes on action_keys;
create trigger action_keys_antes before insert or update or delete on action_keys for each row execute function action_keys_antes();
alter table action_keys enable row level security;
alter table action_keys force row level security;
drop policy if exists acceso on action_keys;
create policy acceso on action_keys to tolatino_app
  using ((select acceso_ve_todo()) or user_id = (select acceso_usuario()))
  with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
select tolatino_privilegios();
commit;
