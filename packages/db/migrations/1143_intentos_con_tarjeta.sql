-- 1143 · ADM-50 (24 dic) · Los intentos de pagar con tarjeta con la persona en la app. Stripe contesta lo mismo a la misma llave durante 24 h: tras un «no» del banco, volver a
-- probar (con otra tarjeta, o con la misma ya con fondos) repetía ese «no». Cada intento queda aquí: tras un «no» definitivo el siguiente estrena llave; un doble toque o un corte
-- de red conserva la suya. Lo escribe lib/pagos/intento-tarjeta.ts. No guarda ningún número de tarjeta: solo su id en la pasarela. Se puede correr dos veces.
begin;
set local lock_timeout = '5s'; set local statement_timeout = '1min';
create table if not exists card_attempts (
  id bigint generated always as identity primary key,
  base_idem text not null check (char_length(base_idem) between 4 and 240),
  grp text not null check (char_length(grp) between 2 and 240),
  n smallint not null check (n between 0 and 999),
  user_id uuid not null references users(id),
  pm text not null check (pm ~ '^pm_[A-Za-z0-9_]{3,200}$'),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'enviado' check (status in ('enviado', 'sin_respuesta', 'retenido', 'accion', 'revisar', 'no', 'soltado')),
  payment_intent text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz not null default now(),
  done_at timestamptz,
  unique (base_idem, n)
);
create index if not exists card_attempts_abiertos_idx on card_attempts (grp) where status in ('enviado', 'sin_respuesta', 'revisar');
create index if not exists card_attempts_usuario_idx on card_attempts (user_id, sent_at desc);
comment on table card_attempts is 'Un intento de retener una tarjeta con la persona en la app: su llave (base_idem y n), cuál pago es (grp) y cómo terminó. Nada se borra.';
grant select, insert, update on card_attempts to tolatino_app;
create or replace function card_attempts_no_borra() returns trigger language plpgsql as $$ begin raise exception 'un intento con tarjeta no se borra'; end $$;
drop trigger if exists card_attempts_no_borra on card_attempts;
create trigger card_attempts_no_borra before delete on card_attempts for each row execute function card_attempts_no_borra();
select tolatino_privilegios();
commit;
