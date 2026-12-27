-- Semilla de pruebas · Comida, F-1 a F-3 · SOLO SANDBOX (regla 13). Enciende en una base de pruebas, en todas las ciudades, «Pedir para la próxima apertura»
-- (comida.proxima_apertura) y el Fogón (comida.fogon), para que el fundador los vea. En producción nacen apagados y se encienden por ciudad desde el Super Admin.
-- Si alguien del equipo ya tocó el interruptor (updated_by), no se mueve. Idempotente. Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, scope = 'all', cities = '{}', updated_at = now()
    where key in ('comida.proxima_apertura', 'comida.fogon') and not enabled and updated_by is null;
end $$;
commit;
