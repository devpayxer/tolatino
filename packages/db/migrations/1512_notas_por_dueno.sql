-- 1512 · 31 dic · C-12 (docs/diseno/plan/comida-parte-4.md, N1). La nota de un cliente dice de qué dueño del negocio es: una por cliente y dueño. Nada se borra al cambiar de dueño.
-- Cuál se enseña lo decide lib/clientes-comida.ts (DE_HOY).
-- compatible: 1508 no está encendida y nadie tiene notas; el código de antes no se sirvió. Repetible.
-- Vuelta atrás: apagar el interruptor comida.clientes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table cliente_notas add column if not exists id bigint generated always as identity;
alter table cliente_notas add column if not exists dueno uuid references users (id);
do $$ begin
  if exists (select 1 from pg_constraint c where c.conname = 'cliente_notas_pkey' and c.conrelid = 'cliente_notas'::regclass and array_length(c.conkey, 1) = 2) then
    alter table cliente_notas drop constraint cliente_notas_pkey;
    alter table cliente_notas add constraint cliente_notas_pkey primary key (id);
  end if;
end $$;
create unique index if not exists cliente_notas_una on cliente_notas (business_id, user_id, dueno) nulls not distinct;
create index if not exists cliente_notas_dueno on cliente_notas (dueno);

create or replace function cliente_notas_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.dueno := negocio_dueno_al(new.business_id, now()); -- lo pone la base, nunca quien escribe
  else
    if new.business_id <> old.business_id then raise exception 'nota: no cambia de negocio' using errcode = '23514', hint = 'nota_ajena'; end if;
    if new.user_id <> old.user_id then
      if fusion_en_curso(old.user_id, new.user_id) then return new; end if;
      raise exception 'nota: no cambia de persona' using errcode = '23514', hint = 'nota_ajena';
    end if;
    if coalesce(current_setting('tl.purga', true), '') = 'si' then return new; end if;
    if cuenta_que_queda(new.dueno) is distinct from cuenta_que_queda(old.dueno) then raise exception 'nota: no cambia de dueño' using errcode = '23514', hint = 'nota_ajena'; end if;
    if (to_jsonb(new) - 'escrita_por' - 'dueno') = (to_jsonb(old) - 'escrita_por' - 'dueno') then return new; end if;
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

select tolatino_privilegios();
commit;
