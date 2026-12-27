-- 1382 · 25 dic · Una cuenta que ya se unió a otra no empieza un plan de cada mes ni aparta una renta (cuenta_unida_no_recibe, 0714). El que llega mientras se unen espera a que termine la
--   unión y no entra. Lo que la cuenta ya tenía se puede seguir cerrando.
--   tarjeta_ajena: sí o no, la tarjeta está guardada en otra cuenta (la que se unió y se fue). El plan o la renta piden entonces una de la persona, sin esperar a que falle un cobro.
-- compatible: la app anterior solo escribe estas filas para cuentas abiertas. Repetible. Vuelta atrás: quitar los dos disparadores y la función (después de volver a la app anterior).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

do $$
declare x text[];
begin
  foreach x slice 1 in array array[['plan_subscriptions', 'user_id'], ['rentals', 'user_id']] loop
    execute format('drop trigger if exists %I on %I', x[1] || '_cuenta_unida', x[1]);
    execute format('create trigger %I before insert or update of %I on %I for each row execute function cuenta_unida_no_recibe(%L)', x[1] || '_cuenta_unida', x[2], x[1], x[2]);
  end loop;
end $$;

create or replace function tarjeta_ajena(p_pm text, p_usuario uuid) returns boolean language sql stable security definer set search_path = public, pg_temp
  as $$ select exists (select 1 from payment_methods m where m.stripe_pm_id = p_pm and m.user_id <> p_usuario) $$;
revoke execute on function tarjeta_ajena(text, uuid) from public;
grant execute on function tarjeta_ajena(text, uuid) to tolatino_app;

select tolatino_privilegios();

commit;
