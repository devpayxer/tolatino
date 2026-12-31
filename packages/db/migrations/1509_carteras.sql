-- 1509 · 31 dic 2026 · C-7b (docs/diseno/plan/comida-parte-4.md, reglas W1 y W2; BT). Apple Pay, Google Pay y Cash App.
--   · payments.cartera: con cuál se pagó (lo que dijo la pasarela, nunca la pantalla). Nula = tarjeta. No cambia después.
--   · Un interruptor por cartera y ciudad, apagados.
-- compatible: columna nueva y nula; la app anterior no la usa. La comprobación solo mira lo nuevo (not valid).
-- Vuelta atrás: apagar los interruptores. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table payments add column if not exists cartera text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payments_cartera') then
    alter table payments add constraint payments_cartera check (cartera in ('apple', 'google', 'cashapp')) not valid;
  end if;
end $$;
comment on column payments.cartera is 'Con qué cartera se pagó: apple, google o cashapp. Nula: con tarjeta.';

insert into feature_flags (key, enabled, scopable, note) values
  ('pagos.apple_pay', false, true, 'C-7b · Pagar un pedido de Comida con Apple Pay. Antes, en Stripe: registrar el dominio. Por ciudad.'),
  ('pagos.google_pay', false, true, 'C-7b · Pagar un pedido de Comida con Google Pay. Antes, en Stripe: registrar el dominio. Por ciudad.'),
  ('pagos.cash_app', false, true, 'C-7b · Pagar un pedido de Comida de hoy con Cash App (retiene 7 días). Antes: activarla en Stripe. Por ciudad.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
