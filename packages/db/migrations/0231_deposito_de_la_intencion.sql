-- 0231 · Rentas 3-D Secure, dos detalles (LAUNCH 9q, 28 nov; revisión de otro modelo), (B): el depósito retenido para un cobro fuera de sesión
-- (offsession_charges.hold_pi: el de la renta al recogerla) lo soltaba quien cerraba la intención, DESPUÉS de cerrarla. Si el proceso se cortaba entre los
-- dos pasos, la retención quedaba en la tarjeta sin alerta (Stripe la suelta sola a los ~7 días). Ahora (lib/cobro-fuera.ts › soltarDepositoDe y el barrido
-- barrerCobrosFuera › depositoSinSoltar) cada depósito dice qué pasó con él y el barrido suelta el que nadie soltó, una vez:
--   closed_at      cuándo la intención dejó de estar en camino (lo pone la base al cerrarla, una vez): el barrido espera su gracia antes de tocar el depósito.
--   hold_claim_at  quién tomó el soltarlo: el flujo que la cerró (justo después, si nadie lo tomó) o el barrido pasada la gracia. Uno solo lo suelta; si
--                  quien lo tomó se cortó antes de anotar lo que pasó, el barrido lo vuelve a tomar pasada la gracia.
--   hold_end       qué pasó con el depósito: 'released' (Stripe lo soltó), 'booked' (está en el libro de la renta: lo suelta o lo cobra su cierre) o
--                  'alert' (no se soltó o ya estaba cobrado: el equipo de dinero tiene su alerta hold_stuck suelta:<pi>). Se anota una vez; hold_end_at, cuándo.
-- Las intenciones cerradas antes de esta migración no tienen closed_at: el barrido no las toca (su depósito lo soltó su flujo de entonces).
-- Idempotente; nada se borra.
-- compatible: solo suma columnas nulas que la app anterior no lee ni escribe y un disparador aparte que, al cerrar una intención, pone closed_at; lo que la app anterior escribe sigue valiendo igual.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table offsession_charges add column if not exists closed_at timestamptz;
alter table offsession_charges add column if not exists hold_claim_at timestamptz;
alter table offsession_charges add column if not exists hold_end text check (hold_end in ('released', 'booked', 'alert'));
alter table offsession_charges add column if not exists hold_end_at timestamptz;

-- Un disparador aparte (offsession_charges_antes, de 0203, sigue igual y corre antes por su nombre).
create or replace function offsession_charges_deposito() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.closed_at := null; new.hold_claim_at := null; new.hold_end := null; new.hold_end_at := null;
    return new;
  end if;
  if old.status = 'pending' and new.status <> 'pending' then new.closed_at := now();
  elsif new.closed_at is distinct from old.closed_at then raise exception 'cobro_fuera: closed_at lo pone la base al cerrar la intención';
  end if;
  if (new.hold_claim_at is not null or new.hold_end is not null) and new.hold_pi is null then raise exception 'cobro_fuera: sin depósito no hay qué soltar'; end if;
  if old.hold_end is not null and (new.hold_end, new.hold_end_at, new.hold_claim_at) is distinct from (old.hold_end, old.hold_end_at, old.hold_claim_at) then
    raise exception 'cobro_fuera: lo que pasó con el depósito se anota una vez';
  end if;
  if old.hold_end is null and new.hold_end is not null then new.hold_end_at := now();
  elsif new.hold_end_at is distinct from old.hold_end_at then raise exception 'cobro_fuera: hold_end_at lo pone la base';
  end if;
  return new;
end $$;
drop trigger if exists offsession_charges_deposito on offsession_charges;
create trigger offsession_charges_deposito before insert or update on offsession_charges for each row execute function offsession_charges_deposito();

-- Lo que el barrido mira cada vuelta: solo los depósitos de intenciones cerradas sin anotar (los soltados, en el libro o con su alerta salen del índice).
create index if not exists offsession_charges_deposito_idx on offsession_charges (closed_at) where hold_pi is not null and hold_end is null and closed_at is not null;

commit;
