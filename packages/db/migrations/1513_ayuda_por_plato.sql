-- 1513 · 1 ene 2027 · La ayuda de Comida plato por plato (docs/diseno/plan/comida-ayuda-motor.md, reglas A1 a A4, F1 y B9).
--   · help_request_items: cada plato de una ayuda, por su línea del pedido: qué pasó, cuántos, la foto y cuánto se pagó por eso (lo calcula el servidor; «le falta algo» y «tamaño equivocado» no llevan).
--   · help_requests.solved: lo que la persona contesta a «¿Se resolvió?», una vez.
--   · Tres interruptores apagados y cuatro números de Configuración.
-- compatible: tabla y columnas nuevas que el código de antes no lee; los interruptores nacen apagados.
-- Vuelta atrás: apagar los interruptores. Lo pedido por plato se sigue leyendo en help_requests.items y reason, que se llenan como siempre. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists help_request_items (
  id          bigint generated always as identity primary key,
  help_id     bigint not null references help_requests (id),
  line_id     bigint not null references operation_lines (id),
  business_id text not null references businesses (id),
  user_id     uuid references users (id),
  city_id     text not null references cities (id),
  qty         integer not null constraint help_request_items_qty check (qty between 1 and 99),
  what        text not null constraint help_request_items_what check (what in ('no_llego', 'falta_algo', 'tamano', 'otro_plato', 'frio', 'danado')),
  note        text constraint help_request_items_note check (char_length(note) between 1 and 200),
  photo_id    uuid references media (id),
  amount_cents integer constraint help_request_items_monto check (amount_cents between 0 and 1000000),
  created_at  timestamptz not null default now(),
  constraint help_request_items_linea unique (help_id, line_id),
  constraint help_request_items_sin_monto check (what not in ('falta_algo', 'tamano') or amount_cents is null),
  constraint help_request_items_con_foto check (what not in ('otro_plato', 'frio', 'danado') or photo_id is not null)
);
create index if not exists help_request_items_linea_idx on help_request_items (line_id);
create index if not exists help_request_items_ciudad_idx on help_request_items (city_id);
create index if not exists help_request_items_negocio_idx on help_request_items (business_id);
create index if not exists help_request_items_persona_idx on help_request_items (user_id);
create unique index if not exists help_request_items_foto_idx on help_request_items (photo_id) where photo_id is not null;

-- Lo que no puede fallar aunque falle el código: la línea es de ese pedido, no se piden más de los que llevaba, y lo pedido no se cambia después.
create or replace function help_request_items_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare l operation_lines; h help_requests;
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') and new.user_id is not null and fusion_en_curso(old.user_id, new.user_id) then return new; end if;
    if coalesce(current_setting('tl.purga', true), '') = 'si' and (to_jsonb(new) - 'note') = (to_jsonb(old) - 'note') and new.note is null then return new; end if;
    raise exception 'ayuda: lo que se pidió por plato no se cambia' using errcode = '23514', hint = 'ayuda_plato_fijo';
  end if;
  select * into h from help_requests where id = new.help_id;
  select * into l from operation_lines where id = new.line_id;
  if h.id is null or l.id is null or l.operation_id <> h.operation_id or new.city_id <> h.city_id or new.business_id <> h.business_id or new.user_id is distinct from h.user_id then raise exception 'ayuda: ese plato no es de ese pedido' using errcode = '23514', hint = 'ayuda_plato_ajeno'; end if;
  if new.qty > l.qty then raise exception 'ayuda: más platos de los que se pidieron' using errcode = '23514', hint = 'ayuda_plato_de_mas'; end if;
  return new;
end $$;
drop trigger if exists help_request_items_antes on help_request_items;
create trigger help_request_items_antes before insert or update on help_request_items for each row execute function help_request_items_antes();

alter table help_request_items enable row level security;
alter table help_request_items force row level security;
drop policy if exists acceso on help_request_items;
create policy acceso on help_request_items to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false));

alter table help_requests add column if not exists solved boolean;
alter table help_requests add column if not exists solved_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'help_requests_solved_check') then
    alter table help_requests add constraint help_requests_solved_check check ((solved is null) = (solved_at is null)) not valid;
  end if;
end $$;

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.ayuda_por_plato', false, true, 'Ayuda de Comida · Se pide plato por plato, con qué pasó y cuántos, y el servidor calcula cuánto se pagó por eso. Por ciudad.'),
  ('comida.devolver_al_momento', false, true, 'Ayuda de Comida · Lo que no llegó o llegó mal se devuelve al momento, hasta el tope de Configuración. Necesita la ayuda por plato. Apagarlo solo deja de ofrecerla: lo hecho se termina y se reclama. Por ciudad.'),
  ('comida.pasar_a_recoger', false, true, 'Comida · Un pedido a domicilio sin repartidor puede pasar a recoger: vuelven el envío y la propina. Por ciudad.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('ayuda_momento_cents', 100, 5000, 1500, '{"es":"centavos","en":"cents"}', 'negocios', '{"es":"Devolución al momento · hasta cuánto","en":"Instant refund · up to how much"}',
    '{"es":"Lo más que se devuelve al momento por un pedido de Comida, con impuesto. Si lo pedido pasa de aquí, contesta el negocio.","en":"The most that is refunded instantly for a food order, tax included. Above this, the business answers."}', 66),
  ('ayuda_momento_veces', 1, 10, 2, '{"es":"veces","en":"times"}', 'negocios', '{"es":"Devolución al momento · cuántas veces","en":"Instant refund · how many times"}',
    '{"es":"Cuántas veces puede usarla una misma persona en los días de abajo.","en":"How many times one person can use it within the days below."}', 67),
  ('ayuda_momento_dias', 7, 90, 30, '{"es":"días","en":"days"}', 'negocios', '{"es":"Devolución al momento · en cuántos días","en":"Instant refund · within how many days"}',
    '{"es":"Los días en los que se cuentan esas veces.","en":"The days over which those times are counted."}', 68),
  ('ayuda_reclamo_dias', 1, 30, 14, '{"es":"días","en":"days"}', 'negocios', '{"es":"Devolución al momento · días para reclamar","en":"Instant refund · days to dispute"}',
    '{"es":"Cuántos días tiene el negocio para reclamar una devolución al momento. Un cambio vale para las nuevas.","en":"How many days the business has to dispute an instant refund. A change applies to new ones."}', 69)
on conflict (key) do nothing;

revoke execute on function help_request_items_antes() from public;
select tolatino_privilegios();
commit;
