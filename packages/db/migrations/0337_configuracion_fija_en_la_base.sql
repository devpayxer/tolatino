-- 0337 · E7 · LAUNCH «editable=false de Configuración lo hace cumplir la app, no la base (9w-12r1)». Las claves fijas del catálogo (config_keys con
-- editable = false: hoy pagos_banco_dia, repartidor_pago_dia y reparto_devolucion_firma_cents) solo cambian con una migración aprobada por el fundador;
-- cambiarConfig ya lo negaba, pero una escritura directa a platform_config (o poner editable = true en config_keys) lo saltaba. Ahora lo niega la base:
-- · platform_config_fija: insertar o cambiar el valor de una clave fija se niega (check_violation, hint «config_fija»). Quitar su fila se deja: vuelve
--   al valor de fábrica (def), que es el fijo. Una fila con el mismo valor que el de fábrica también se deja (no cambia nada).
-- · config_keys_fija: una clave fija no deja de serlo, no se quita ni cambia su valor de fábrica o sus límites desde fuera de una migración.
-- La salida es SOLO de una migración (o de una prueba que lo dice): «set local tolatino.config_fija = 'migracion'» dentro de su transacción. La app nunca
-- lo escribe (guardián configFijaEnLaBase).
-- Es una protección contra ERRORES (una escritura directa por descuido, un script de soporte, una prueba), no contra una intrusión: quien tenga
-- acceso de escritura a la base como su dueño puede poner la marca o quitar el trigger. Contra eso protegen los permisos de la base y la auditoría.
-- compatible: la app anterior ya no escribía claves fijas (cambiarConfig las niega antes); nada de lo que lee cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function config_fija_por_migracion() returns boolean language sql stable as $$
  select coalesce(current_setting('tolatino.config_fija', true), '') = 'migracion'
$$;

create or replace function platform_config_fija() returns trigger language plpgsql as $$
declare c config_keys; v numeric;
begin
  select * into c from config_keys where key = new.key;
  if not found or c.editable or config_fija_por_migracion() then return new; end if;
  if tg_op = 'UPDATE' and old.key = new.key and old.value is not distinct from new.value then return new; end if;
  begin v := (new.value #>> '{}')::numeric; exception when others then v := null; end;
  if v is not null and v = c.def then return new; end if;
  raise exception 'config %: es fija (editable = false); solo se cambia con una migración / it is fixed (editable = false); only a migration changes it', new.key
    using errcode = 'check_violation', hint = 'config_fija';
end $$;
drop trigger if exists platform_config_fija on platform_config;
create trigger platform_config_fija before insert or update on platform_config for each row execute function platform_config_fija();

create or replace function config_keys_fija() returns trigger language plpgsql as $$
begin
  if old.editable or config_fija_por_migracion() then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' or new.editable or new.key <> old.key or new.def <> old.def or new.min <> old.min or new.max <> old.max then
    raise exception 'config %: es fija (editable = false); solo una migración la cambia / it is fixed; only a migration changes it', old.key
      using errcode = 'check_violation', hint = 'config_fija';
  end if;
  return new;
end $$;
drop trigger if exists config_keys_fija on config_keys;
create trigger config_keys_fija before update or delete on config_keys for each row execute function config_keys_fija();
commit;
