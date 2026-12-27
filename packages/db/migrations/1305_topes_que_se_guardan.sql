-- 24 dic · Seguridad (junta). La limpieza de los topes, con las ventanas largas de todos: cada contador se guarda un poco más que su ventana. Una sola lista; quien agregue un tope de una hora o de
--   un día lo suma AQUÍ, en una migración nueva que la lleve entera (guardián topesQueSeGuardan).
-- compatible: misma firma; solo guarda contadores más tiempo. Vuelta atrás: el cuerpo de la 1229.
begin;
set local lock_timeout = '5s';
create or replace function topes_purgar() returns integer language plpgsql as $$
declare n integer;
begin
  with x as (delete from rate_counters where scope not in ('corte', 'corte_fallas')
                and window_start < clock_timestamp() - case when scope in ('errores_descartados', 'baja_tel', 'baja_mandao', 'codigo_baja', 'codigo_baja_total', 'dmca_ip_dia', 'dmca_dia') then interval '25 hours'
                                                            when scope = 'ramp_subir' then interval '70 minutes'
                                                            when scope in ('com_editar', 'dmca_ip_hora', 'dmca_intentos') then interval '70 minutes' else interval '10 minutes' end returning 1)
  select count(*) into n from x;
  return n;
end $$;
select tolatino_privilegios();
commit;
