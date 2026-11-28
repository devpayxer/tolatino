-- 0236 · Rentas: el «cambia la tarjeta» de la 0232 con tope (LAUNCH 9q «"Cambia la tarjeta" (0232): un aviso que falla siempre deja la tarea en rojo sin
-- tope», 28 nov, revisión de Fable). Si los avisos de una intención no quedaban nunca (avisos › avisar dice false para siempre: la plantilla o la persona
-- ya no están, o el aviso falla siempre igual), la intención seguía 'marked' y la tarea cobrosFuera salía roja en cada vuelta del barrido, sin fin y sin
-- que nadie del equipo lo supiera por otra vía. Ahora (lib/rentas.ts › pedirTarjeta, lib/cobro-fuera.ts › barrerCobrosFuera):
--   card_ask_tries   cuántos intentos de mandar los avisos no quedaron (0 al nacer; solo sube, de uno en uno, mientras la intención espera sus avisos).
--   card_ask_try_at  cuándo fue el último que no quedó (lo pone la base al subir card_ask_tries): el barrido lo reintenta pasada su espera
--                    (cobro-fuera › TARJETA_ESPERA_MIN: 1, 5, 15 y 30 minutos desde el anterior), no en cada vuelta.
--   card_ask 'unsent' (final): el intento que no quedó con todos los reintentos gastados. Los avisos no se mandaron; el equipo de dinero tiene su alerta
--                    (hold_stuck tarjeta:<intención>, una vez) y el barrido ya no la reintenta. Solo desde 'marked' y en la MISMA sentencia que cuenta ese
--                    intento. card_ask_at dice cuándo, como en 'done' y 'skipped'.
-- Idempotente; nada se borra.
-- compatible: solo suma dos columnas que la app anterior no lee ni escribe (la que no admite nulos, con 0 por omisión), amplía el check de card_ask con 'unsent' (la app anterior nunca lo escribe y no toma una intención en 'unsent': pedirTarjeta y el barrido solo miran 'owed' y 'marked') y el disparador sigue dejando exactamente lo que dejaba (solo suma marked → unsent y el contador, que la app anterior no toca).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table offsession_charges add column if not exists card_ask_tries smallint not null default 0;
alter table offsession_charges add column if not exists card_ask_try_at timestamptz;
-- El check de card_ask se cambia por uno que suma 'unsent'. El «not valid» + «validate» en la MISMA transacción no ahorra nada: el drop/add ya tomó el
-- candado exclusivo de la tabla hasta el commit y validate la recorre igual. Es inofensivo hoy, con la tabla casi vacía; a escala (crece con cada cobro
-- con tarjeta guardada) irían en dos migraciones: el add … not valid en una y el validate en otra, que solo pide un candado que deja escribir.
alter table offsession_charges drop constraint if exists offsession_charges_card_ask_check;
alter table offsession_charges add constraint offsession_charges_card_ask_check check (card_ask in ('owed', 'marked', 'done', 'skipped', 'unsent')) not valid;
alter table offsession_charges validate constraint offsession_charges_card_ask_check;

-- El mismo disparador de la 0232 (misma firma), con el estado final y el contador.
create or replace function offsession_charges_tarjeta() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.card_ask := null; new.card_ask_at := null; new.card_ask_tries := 0; new.card_ask_try_at := null; return new; end if;
  if new.card_ask is distinct from old.card_ask
     and not ((old.card_ask is null and new.card_ask = 'owed' and old.status = 'pending' and new.status = 'failed' and new.kind = 'renta')
           or (old.card_ask = 'owed' and new.card_ask in ('marked', 'skipped'))
           or (old.card_ask = 'marked' and new.card_ask = 'done')
           or (old.card_ask = 'marked' and new.card_ask = 'unsent' and new.card_ask_tries = old.card_ask_tries + 1)) then
    raise exception 'cobro_fuera_tarjeta: % no pasa a %', coalesce(old.card_ask, 'nada'), coalesce(new.card_ask, 'nada');
  end if;
  if new.card_ask in ('done', 'skipped', 'unsent') and new.card_ask is distinct from old.card_ask then new.card_ask_at := now();
  elsif new.card_ask_at is distinct from old.card_ask_at then raise exception 'cobro_fuera_tarjeta: card_ask_at lo pone la base';
  end if;
  -- Los intentos que no quedaron: solo mientras espera sus avisos ('marked'), de uno en uno; cuándo, lo pone la base.
  if new.card_ask_tries is distinct from old.card_ask_tries then
    if old.card_ask is distinct from 'marked' or new.card_ask_tries is distinct from old.card_ask_tries + 1 then
      raise exception 'cobro_fuera_tarjeta: los intentos no pasan de % a %', old.card_ask_tries, new.card_ask_tries;
    end if;
    new.card_ask_try_at := now();
  elsif new.card_ask_try_at is distinct from old.card_ask_try_at then raise exception 'cobro_fuera_tarjeta: card_ask_try_at lo pone la base';
  end if;
  return new;
end $$;

commit;
