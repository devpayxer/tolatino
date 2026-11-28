-- 0232 · Rentas: el «cambia la tarjeta» de un cobro de renta no confirmado cuando el proceso se cortó (LAUNCH 9q, 28 nov). Un «no» del banco al recoger
-- una renta (lib/rentas.ts › falloRecoger: card_failed, el «no pasó» en la línea de tiempo y el aviso «cambia la tarjeta») lo aplicaba quien rechazaba la
-- intención, DESPUÉS de rechazarla y de soltar su depósito. Si el proceso se cortaba en medio, el barrido soltaba el depósito (0231) pero nadie aplicaba el
-- fallo: la renta seguía apartada sin decirle nada al cliente ni al negocio. Ahora lo que se debe entra con el rechazo, en su MISMA sentencia, y se aplica
-- una vez (lib/rentas.ts › pedirTarjeta: quien la rechazó, justo después, o el barrido barrerCobrosFuera pasada la gracia):
--   card_ask     null: nada que pedir · 'owed': la intención de recoger una renta se rechazó por un «no» del banco y se debe lo de falloRecoger · 'marked':
--                card_failed y el «no pasó» ya están (en una transacción con este estado); faltan los avisos · 'done': los avisos quedaron (o la renta ya
--                no los esperaba) · 'skipped': la renta ya no lo esperaba (salió, se canceló o hubo otro cobro después): nada se aplicó.
--   card_ask_at  cuándo quedó 'done' o 'skipped' (lo pone la base).
-- 'owed' solo entra con el rechazo (pending → failed) de una renta; después solo avanza owed → marked | skipped y marked → done, una vez.
-- Las intenciones rechazadas antes de esta migración no tienen card_ask: nadie las toca (su fallo lo aplicó su flujo de entonces).
-- Idempotente; nada se borra.
-- compatible: solo suma dos columnas nulas que la app anterior no lee ni escribe, un disparador aparte que solo mira esas dos columnas y dos índices; lo que la app anterior escribe sigue valiendo igual.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table offsession_charges add column if not exists card_ask text check (card_ask in ('owed', 'marked', 'done', 'skipped'));
alter table offsession_charges add column if not exists card_ask_at timestamptz;

-- Un disparador aparte (offsession_charges_antes, de 0203, y offsession_charges_deposito, de 0231, siguen igual y corren antes por su nombre).
create or replace function offsession_charges_tarjeta() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.card_ask := null; new.card_ask_at := null; return new; end if;
  if new.card_ask is distinct from old.card_ask
     and not ((old.card_ask is null and new.card_ask = 'owed' and old.status = 'pending' and new.status = 'failed' and new.kind = 'renta')
           or (old.card_ask = 'owed' and new.card_ask in ('marked', 'skipped'))
           or (old.card_ask = 'marked' and new.card_ask = 'done')) then
    raise exception 'cobro_fuera_tarjeta: % no pasa a %', coalesce(old.card_ask, 'nada'), coalesce(new.card_ask, 'nada');
  end if;
  if new.card_ask in ('done', 'skipped') and new.card_ask is distinct from old.card_ask then new.card_ask_at := now();
  elsif new.card_ask_at is distinct from old.card_ask_at then raise exception 'cobro_fuera_tarjeta: card_ask_at lo pone la base';
  end if;
  return new;
end $$;
drop trigger if exists offsession_charges_tarjeta on offsession_charges;
create trigger offsession_charges_tarjeta before insert or update on offsession_charges for each row execute function offsession_charges_tarjeta();

-- Lo que el barrido mira cada vuelta: solo lo que se debe (lo aplicado o saltado sale del índice).
create index if not exists offsession_charges_tarjeta_idx on offsession_charges (closed_at) where card_ask in ('owed', 'marked');
-- Las intenciones de un objeto (pedirTarjeta mira si hubo otra después de la rechazada; anotarCobro cuenta las de un propósito).
create index if not exists offsession_charges_objeto_idx on offsession_charges (kind, ref_id, id);

commit;
