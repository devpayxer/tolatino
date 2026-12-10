-- 0381 · El plan del Hogar cancelado con avisos debidos de su espera (E2, 10 dic; LAUNCH 9q «0249: lo que queda» (7)). Idempotente; nada se borra.
-- Un plan que se cancela con notice_owed sin vaciar (el proceso se cortó entre decidir la espera, o el seguir, y avisar) se quedaba así para siempre:
-- TOCA_PLAN no toma cancelados, así que esos avisos no salen (bien: hablan de una espera que ya no importa), pero la fila seguía en el índice parcial
-- plan_subs_aviso_debido_idx y en cada vuelta del barrido de los planes. Ahora la BASE vacía los avisos debidos (y su turno) al cancelar, lo cancele
-- quien lo cancele (la persona, el equipo, el borrado de la cuenta), en la misma sentencia.
-- compatible: un disparador nuevo que solo mira el paso a 'cancelled' y deja notice_owed, notice_tries y notice_next_at como los deja vaciarlos
-- (plan_subscriptions_aviso, 0253: avisos vaciados → intentos en 0 y sin turno). La app anterior nunca manda avisos de un plan cancelado; nada cambia para
-- ella. Volver atrás: el disparador sigue; la app anterior no lo nota.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function plan_subscriptions_cancelado_sin_avisos() returns trigger language plpgsql as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' and new.notice_owed is not null then
    new.notice_owed := null; new.notice_tries := 0; new.notice_next_at := null;
  end if;
  return new;
end $$;
drop trigger if exists plan_subscriptions_cancelado_sin_avisos on plan_subscriptions;
create trigger plan_subscriptions_cancelado_sin_avisos before update of status on plan_subscriptions for each row execute function plan_subscriptions_cancelado_sin_avisos();

-- Los que ya estaban así (sandbox; en producción no hay planes todavía): se vacían una vez, por el índice parcial.
update plan_subscriptions set notice_owed = null where status = 'cancelled' and notice_owed is not null;

commit;
