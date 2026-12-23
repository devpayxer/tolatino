-- Semilla de pruebas · Iglesias, Ig-6 · SOLO SANDBOX (regla 13). La despensa del sábado de Parroquia Santa María (0073) lleva cupos: 6 cada 30 minutos.
-- Sin turnos de nadie y sin tocar el interruptor (sigue apagado). Idempotente. Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  insert into aid_slots (aid_time_id, business_id, city_id, slot_min, per_hour)
    select t.id, t.business_id, t.city_id, 30, 12 from aid_times t join businesses b on b.id = t.business_id
     where t.business_id = 'parroquia-santa-maria' and b.is_demo and t.what = 'despensa' and t.dow = 6 and t.removed_at is null
    on conflict (aid_time_id) do nothing;
end $$;
commit;
