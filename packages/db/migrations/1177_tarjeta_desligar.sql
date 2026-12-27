-- 1177 · 23 dic · POR-2. Una tarjeta quitada se marca primero en la base y después se desliga en Stripe. Si Stripe no contesta, queda anotado y lo reintenta el
-- barrido (lib/tarjeta-depende.ts › barrerDesligues): detach_due_at es su próximo turno (nulo: nada pendiente) y detach_tries, los intentos que no salieron.
--
-- compatible: columnas nuevas que la app anterior no lee. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table payment_methods add column if not exists detach_due_at timestamptz;
alter table payment_methods add column if not exists detach_tries smallint not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payment_methods_desligar' and conrelid = 'payment_methods'::regclass) then
    alter table payment_methods add constraint payment_methods_desligar check (detach_due_at is null or status = 'removed');
  end if;
end $$;
create index if not exists payment_methods_desligar_idx on payment_methods (detach_due_at) where detach_due_at is not null;
commit;
