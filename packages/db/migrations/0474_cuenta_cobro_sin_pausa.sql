-- 0474 · Seguridad · S-02 · Lo que la compra de un cliente sabe de la cuenta de cobro del negocio (negocio_cuenta_cobro, 0467) se angosta: si hay cuenta
-- y si cobra. Ya no dice si To'Latino pausó los pagos de ese negocio (eso es de la plataforma y del negocio dueño: Transacciones y su panel › Cobros).
--
-- Como Stripe Connect y DoorDash: pausar los pagos al banco de un negocio no apaga sus cobros; el dinero queda retenido en su cuenta hasta que se quita
-- la pausa (pagos-banco.ts pone sus pagos a mano; la liquidación de un evento queda RETENIDA «cuenta»). Así ya cobraban el pedido, el mercado, el plan,
-- la renta y el estimado; la cita, la inscripción, la noche y el boleto ahora igual (solo «cobra»).
--
-- compatible: la firma no cambia (cuenta, cobra, pausada); «pausada» queda siempre en false para que la versión anterior de la app, que todavía pide
-- «cobra and not pausada», funcione igual que la nueva mientras dura el cambio. Ningún dato cambia.
-- Vuelta atrás: la definición de 0467 (select a.stripe_account_id, a.charges_enabled, a.payouts_paused …) y su revoke/grant.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- Cero o una fila: la cuenta (a nombre de quién sale el cobro) y si cobra. «pausada», siempre false (solo por la firma; ver arriba).
create or replace function negocio_cuenta_cobro(p_negocio text) returns table (cuenta text, cobra boolean, pausada boolean) language sql stable security definer set search_path = public, pg_temp
  as $$ select a.stripe_account_id, a.charges_enabled, false from stripe_accounts a where a.business_id = p_negocio $$;

revoke execute on function negocio_cuenta_cobro(text) from public;
grant execute on function negocio_cuenta_cobro(text) to tolatino_app;

select tolatino_privilegios();

commit;
