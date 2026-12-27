-- 1151 · 24 dic · cita_por_pagar(cita): lo que falta por pagarle al negocio en persona en una cita ya cerrada (S-108): lo de cita_en_persona (0582) menos lo que ya había anotado antes de
--   cerrar (counter_cents, 1150), mientras no diga cómo le pagaron el resto. Quien la llama ya comprobó que la cita es suya. Solo la app la puede llamar.
-- compatible: función nueva; la app anterior no la usa. Repetible.
begin;
create or replace function cita_por_pagar(p_op bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select (e.n - case when coalesce(o.local_paid, 'unpaid') = 'unpaid' then least(e.n, o.counter_cents) else 0 end)::integer
    from operations o cross join lateral (select cita_en_persona(o.id) as n) e where o.id = p_op
$$;
revoke execute on function cita_por_pagar(bigint) from public;
grant execute on function cita_por_pagar(bigint) to tolatino_app;
commit;
