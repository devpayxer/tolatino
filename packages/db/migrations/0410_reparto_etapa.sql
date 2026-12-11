-- 0410 · 9dd-5 (decisión BN; plan doordash-drive.md §7) · El candado de etapa del reparto. Se abre con el repartidor del negocio (el fijo) y DoorDash Drive de
-- respaldo; el repartidor independiente de To'Latino, Envíos y Mandao son la SEGUNDA etapa: no se borran ni se desarman, quedan APAGADOS.
-- · platform_config.reparto_etapa = 1 (no está en el catálogo de Configuración: no se edita en pantalla; solo lo cambia una migración con la decisión del
--   fundador, o la semilla de pruebas del sandbox, que pone 2 como `entorno = pruebas`). Sin fila, vale 1: falla cerrada.
-- · reparto_etapa_actual(), reparto_segunda_etapa_clave(k) y reparto_etapa_abierta(k): con etapa 1, los SIETE interruptores de la segunda etapa
--   (reparto.independientes, reparto.envios, reparto.mandao, reparto.llamada_oculta, reparto.chat_cliente, repartidor.cobrar_ahora, repartidor.dinero) cuentan APAGADOS
--   aunque su fila diga que están encendidos: flag_en_ciudad y flag_para (por donde pasa todo el código) los devuelven en falso.
-- · feature_flags_segunda_etapa: con etapa 1 la base no deja ENCENDER uno de los siete (insert o update con enabled = true), ni a mano ni desde la app.
--   Apagarlos siempre se puede.
-- · repartidor.dinero (el dinero del independiente: cuentas Stripe Connect, cobro por tramo, pago del lunes) va con los otros seis: repartidor_dinero_on() pasa por
--   flag_para, así que con etapa 1 también quedan apagados sus triggers (leg_charges, driver_payouts) y el barrido.
-- · platform_config_reparto_etapa: la clave reparto_etapa NO la cambia la app (el rol tolatino_app no puede insertarla, cambiarla ni borrarla): solo quien
--   es dueño de la tabla, que es quien corre las migraciones y la semilla de pruebas.
-- Guardián segundaEtapaApagada; al revés: pruebas/alreves/alrevesSegundaEtapa.cjs; prueba de punta a punta: etapa1.
-- compatible: con etapa 1 nada que hoy esté encendido en producción cambia (los seis nacieron apagados y siguen así); el sandbox y las pruebas ponen etapa 2
-- (semilla 0067) y se comportan como hasta hoy. La app anterior no escribe esa clave.
-- Nota: llamada_sin_intento (0273) lee feature_flags directo: no se toca (alrevesLlamada la guarda tal cual); no se puede encender con etapa 1 (el trigger lo niega).
-- Vuelta atrás: restaurar flag_en_ciudad (0270) y flag_para (0140) y quitar el trigger feature_flags_segunda_etapa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into platform_config (key, value, note, updated_by) values
  ('reparto_etapa', '1'::jsonb, '9dd-5 · Etapa del reparto: 1 = repartidor del negocio y DoorDash Drive; 2 = además independiente de To''Latino, Envíos y Mandao. Solo la cambia una migración con la decisión del fundador.', 'migración 0410')
on conflict (key) do nothing;

create or replace function reparto_etapa_actual() returns integer language sql stable as $$
  select coalesce((select case when value #>> '{}' ~ '^[0-9]{1,3}$' then (value #>> '{}')::integer end from platform_config where key = 'reparto_etapa'), 1)
$$;

create or replace function reparto_segunda_etapa_clave(k text) returns boolean language sql immutable as $$
  select k = any (array['reparto.independientes', 'reparto.envios', 'reparto.mandao', 'reparto.llamada_oculta', 'reparto.chat_cliente', 'repartidor.cobrar_ahora', 'repartidor.dinero'])
$$;

create or replace function reparto_etapa_abierta(k text) returns boolean language sql stable as $$
  select not reparto_segunda_etapa_clave(k) or reparto_etapa_actual() >= 2
$$;

create or replace function flag_en_ciudad(k text, ciudad text) returns boolean language sql stable as $$
  select reparto_etapa_abierta(k) and coalesce((select f.enabled and case f.scope when 'all' then true when 'city' then ciudad = any (f.cities) else false end
                     from feature_flags f where f.key = k), false)
$$;

create or replace function flag_para(k text, u uuid) returns boolean language sql stable as $$
  select reparto_etapa_abierta(k) and coalesce((
    select f.enabled and case f.scope
      when 'all' then true
      when 'city' then exists (select 1 from users x where x.id = u and x.home_city_id = any (f.cities))
      when 'percent' then u is not null and flag_cubeta(f.key, u::text) < f.percent
        and (cardinality(f.cities) = 0 or exists (select 1 from users x where x.id = u and x.home_city_id = any (f.cities)))
      else false end
    from feature_flags f where f.key = k), false)
$$;

create or replace function feature_flags_segunda_etapa() returns trigger language plpgsql as $$
begin
  if new.enabled and reparto_segunda_etapa_clave(new.key) and reparto_etapa_actual() < 2 then
    raise exception 'flag %: es de la segunda etapa del reparto (reparto_etapa = %); no se enciende / it belongs to the second stage of delivery; it cannot be turned on', new.key, reparto_etapa_actual()
      using errcode = 'check_violation', hint = 'segunda_etapa';
  end if;
  return new;
end $$;
drop trigger if exists feature_flags_segunda_etapa on feature_flags;
create trigger feature_flags_segunda_etapa before insert or update on feature_flags for each row execute function feature_flags_segunda_etapa();

create or replace function platform_config_reparto_etapa() returns trigger language plpgsql as $$
begin
  if coalesce(case when tg_op = 'DELETE' then old.key else new.key end, '') = 'reparto_etapa'
     and not pg_has_role(current_user, (select c.relowner from pg_class c where c.oid = 'platform_config'::regclass), 'member') then
    raise exception 'platform_config: reparto_etapa solo la cambia una migración / reparto_etapa can only be changed by a migration'
      using errcode = 'insufficient_privilege', hint = 'reparto_etapa';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists platform_config_reparto_etapa on platform_config;
create trigger platform_config_reparto_etapa before insert or update or delete on platform_config for each row execute function platform_config_reparto_etapa();

select tolatino_privilegios();

commit;
