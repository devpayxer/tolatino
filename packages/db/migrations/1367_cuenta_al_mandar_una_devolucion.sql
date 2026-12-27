-- 1367 · S-123 (25 dic) · Lo devuelto de un cobro, contando la devolución que se va a mandar, para mirar si cabe después de lo que ya dio el banco.
-- Con una resuelta a mano que Stripe ya refleja, cobro_devuelto (0612) la suma dos veces (en refunded_cents y como pendiente) y frenaba lo que el equipo sí puede devolver: la persona
-- recibía de menos. En ese caso, y solo para la que pidió una persona del equipo, la cuenta de cobro_tope_equipo (0617); las del sistema siguen con la más estricta.
-- compatible: función nueva; la app anterior no la usa. Repetible. Vuelta atrás: no hace falta.
begin;
set local lock_timeout = '5s';
create or replace function cobro_devuelto_al_mandar(p_devolucion bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select case when r.initiated_by = 'admin' and cobro_en_duda(p.id) = 'mano'
              then greatest(p.refunded_cents, coalesce((select sum(z.amount_cents) from refunds z where z.payment_id = p.id and z.status in ('done', 'pending')), 0))
              else cobro_devuelto(p.id) end::integer
    from refunds r join payments p on p.id = r.payment_id where r.id = p_devolucion
$$;
revoke execute on function cobro_devuelto_al_mandar(bigint) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function cobro_devuelto_al_mandar(bigint) to tolatino_app; end if;
end $$;
select tolatino_privilegios();
commit;
