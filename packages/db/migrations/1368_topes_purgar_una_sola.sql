-- 1368 · 25 dic · topes_purgar con las dos listas: las cuentas diarias de las bajas por mensaje (S-78, 0826) y las de los avisos de derechos de autor (1229).
-- La 0826 y la 1229 la redefinían cada una con lo suyo: la que corriera última quitaba lo de la otra y esas cuentas se borraban a los 10 minutos, así que un tope diario no contaba el día.
-- compatible: misma firma; solo guarda más tiempo unas cuentas que ya existen. Repetible.
-- Vuelta atrás: volver a crear topes_purgar como en la 1229.
begin;
set local lock_timeout = '5s';
create or replace function topes_purgar() returns integer language plpgsql as $$
declare n integer;
begin
  with x as (delete from rate_counters where scope not in ('corte', 'corte_fallas')
                and window_start < clock_timestamp() - case when scope in ('errores_descartados', 'dmca_ip_dia', 'dmca_dia', 'baja_tel', 'baja_mandao', 'codigo_baja', 'codigo_baja_total') then interval '25 hours'
                                                            when scope = 'ramp_subir' then interval '70 minutes'
                                                            when scope in ('dmca_ip_hora', 'dmca_intentos') then interval '70 minutes' else interval '10 minutes' end returning 1)
  select count(*) into n from x;
  return n;
end $$;
commit;
