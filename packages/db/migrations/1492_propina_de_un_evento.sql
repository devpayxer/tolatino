-- 1492 · C-8a (C20) · La propina de un evento con comida, también en la base: de quien lo pidió, con el evento hecho, entera para el negocio y de $1 a $1,000.
-- El plazo se mira antes de cobrar (lib/catering-cobro.ts): aquí no, para que un cobro que ya salió no quede sin anotar. La de un pedido tiene sus reglas aparte.
-- compatible: un disparador sobre una clase de cobro que hoy nadie escribe en un evento. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create or replace function payments_propina_catering() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations;
begin
  select * into o from operations where id = new.operation_id;
  if o.kind is distinct from 'private_event' or not catering_de(o.id) then return new; end if; -- lo demás lo mira la regla de los pedidos (1501)
  if o.status <> 'done' or o.user_id is distinct from new.user_id or o.business_id is distinct from new.business_id then raise exception 'catering: esa propina no es de este evento' using errcode = '23514', hint = 'catering_paso'; end if;
  if new.fee_cents <> 0 or coalesce(new.service_cents, 0) <> 0 or new.amount_cents not between 100 and 100000 then raise exception 'catering: la propina va entera, de $1 a $1,000' using errcode = '23514', hint = 'catering_monto'; end if;
  return new;
end $$;
revoke execute on function payments_propina_catering() from public;
drop trigger if exists payments_propina_catering on payments;
create trigger payments_propina_catering before insert on payments for each row when (new.kind = 'tip') execute function payments_propina_catering();
select tolatino_privilegios();
commit;
