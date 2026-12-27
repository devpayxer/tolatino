-- 0629 · 24 dic · Seguridad · S-112 · ¿El banco está decidiendo sobre algo de esta cita? cobro_en_disputa (0617) para la cita entera: la disputa que trae la operación y la que solo trae su cobro.
--   Lo que se cierra solo lo pregunta aquí (lib/citas-salidas.ts). Con el permiso de la base: la respuesta no depende de quién mira.
-- compatible: una función nueva; la app anterior no la usa. Vuelta atrás: puede quedarse. Idempotente.
begin;
create or replace function cita_en_disputa(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from disputes d where d.operation_id = p_op and d.status in ('needs_response', 'under_review'))
      or exists (select 1 from payments p where p.operation_id = p_op and cobro_en_disputa(p.id))
$$;
revoke execute on function cita_en_disputa(bigint) from public;
grant execute on function cita_en_disputa(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
