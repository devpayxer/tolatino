-- 0241 · Rentas: dos detalles del «cambia la tarjeta» (LAUNCH 9q, 29 nov: «dos detalles del "cambia la tarjeta" que no son del corte» y «el reintento
-- desde el barrido le avisa al negocio aunque él tocó "La recogió"»). Lo que pedirTarjeta (lib/rentas.ts) aplica una vez por intención (0232, 0236) ahora
-- deja escrito lo que ya se sabe, para que el reintento del barrido diga lo mismo que el flujo y no repita lo que alguien ya leyó:
--   card_ask_changed   (a) al aplicarlo (owed → marked), la renta ya tenía OTRA tarjeta que la de la intención: el cliente la cambió mientras su banco
--                      esperaba confirmar (el depósito o el cobro) o mientras el cobro iba en camino. No se marca card_failed ni se le pide cambiarla (la que
--                      el banco rechazó ya no es la suya); el negocio lee «ya había cambiado la tarjeta: vuelve a tocar "La recogió"». true o false en la
--                      MISMA sentencia que pasa a 'marked'; null antes de eso y en lo que aplicó la app anterior (= se le pidió cambiarla, como siempre).
--   card_ask_biz_told  (2) el negocio ya lo sabe: tocó «La recogió» y lo leyó en la respuesta (falloRecoger), así que el reintento del barrido de un aviso
--                      al cliente que no quedó ya no le manda el suyo (antes siempre: «nadie más se lo dijo»). Solo de false a true, solo mientras la
--                      intención espera sus avisos ('marked') y solo en la MISMA sentencia que cuenta el intento que no quedó (card_ask_tries + 1): si esa
--                      sentencia no queda o el proceso se corta antes, no queda anotado y el barrido sí le avisa (de más, nunca de menos). La ventana que
--                      queda es solo entre esa sentencia y la respuesta que recibe el negocio.
-- Idempotente; nada se borra.
-- compatible: solo suma dos columnas que la app anterior no lee ni escribe (la que no admite nulos, con false por omisión) y un disparador aparte que solo mira esas dos; la app anterior pasa de 'owed' a 'marked' sin anotar card_ask_changed (queda null y vale: lo de siempre, se le pidió cambiarla) y nunca toca card_ask_biz_told, así que todo lo que escribe sigue valiendo igual.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table offsession_charges add column if not exists card_ask_changed boolean;
alter table offsession_charges add column if not exists card_ask_biz_told boolean not null default false;

-- Un disparador aparte: offsession_charges_tarjeta (0232, 0236) sigue igual y corre antes por su nombre (el orden de los «before» es el del nombre).
create or replace function offsession_charges_tarjeta_dicho() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.card_ask_changed := null; new.card_ask_biz_told := false; return new; end if;
  -- (a) Una vez, al aplicarlo: en la misma sentencia que pasa de 'owed' a 'marked'. Después no cambia.
  if new.card_ask_changed is distinct from old.card_ask_changed
     and not (old.card_ask_changed is null and new.card_ask_changed is not null and old.card_ask = 'owed' and new.card_ask = 'marked') then
    raise exception 'cobro_fuera_tarjeta: si la renta ya tenía otra tarjeta se anota una vez, al aplicarlo';
  end if;
  -- (2) De false a true, una vez, mientras espera sus avisos y con el intento que no quedó (en su misma sentencia). Nunca vuelve a false.
  if new.card_ask_biz_told is distinct from old.card_ask_biz_told
     and not (old.card_ask_biz_told = false and new.card_ask_biz_told = true and old.card_ask = 'marked' and new.card_ask_tries = old.card_ask_tries + 1) then
    raise exception 'cobro_fuera_tarjeta: que el negocio ya lo sabe se anota una vez, con el intento que no quedó, mientras espera sus avisos';
  end if;
  return new;
end $$;
drop trigger if exists offsession_charges_tarjeta_dicho on offsession_charges;
create trigger offsession_charges_tarjeta_dicho before insert or update on offsession_charges for each row execute function offsession_charges_tarjeta_dicho();

commit;
