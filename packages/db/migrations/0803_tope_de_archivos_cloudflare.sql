-- Pieza D (apps listas para tiendas) · Cloudflare gratis corta cuerpos de 100 MB: el tope de los archivos del CI de las tiendas baja a 95 MB
-- (máximo y de fábrica). Un valor guardado mayor baja a 95, con su línea de auditoría. Idempotente: la segunda vez no cambia nada.
begin;

update config_keys set max = 95, def = 95
 where key = 'tiendas_archivo_mb' and (max <> 95 or def <> 95);

with antes as (
  select key, value from platform_config where key = 'tiendas_archivo_mb' and (value #>> '{}')::numeric > 95 for update
), baja as (
  update platform_config p set value = '95'::jsonb, note = 'Cloudflare gratis corta en 100 MB: el tope baja a 95', updated_at = now(), updated_by = 'migracion-0803'
    from antes a where p.key = a.key
  returning p.key, a.value as antes
)
insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after)
select 'system', 'migracion-0803', 'config.cambiar', 'platform_config', key, jsonb_build_object('value', antes), jsonb_build_object('value', 95) from baja;

commit;
