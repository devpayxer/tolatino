-- 0449 · Seguridad · S-20 · Las lecturas de los papeles del repartidor exigen quién pide, como las demás funciones definer de 0391.
-- driver_antecedentes_vigentes, driver_documentos_vigentes y driver_papeles_falta corren como su dueño (0391: leen tablas con RLS forzada) y responden
-- sí/no (o qué falta) de una persona. Desde aquí, lo primero que hacen es acceso_exigir_lectura: la propia persona (usuario:<ella>), el equipo o el
-- sistema declarados en la transacción (lib/acceso-db.ts), o el dueño (migraciones, semilla, pruebas). Sin declaración, la base no responde (42501).
-- acceso_exigir_lectura es la regla de acceso_exigir_persona (0391) con cada comparación cerrada (is not distinct from): sin declaración, falso,
-- nunca nulo.
-- Como Supabase/Postgres para una función SECURITY DEFINER: search_path fijo y la identidad de quien pide comprobada dentro de la función, no en quien
-- la llama. La lógica de cada una es la de 0272, igual. driver_papeles_vigentes y driver_indep_requisitos (invoker) heredan la exigencia.
-- Quién las llama, todos ya declaran (o declaran desde este mismo cambio): misPapeles (usuario), driver_indep_al_dia (ya exige persona: el mismo
-- texto), papeles_barrido (sistema), el despacho de lib/repartidor-ofertas.ts (ronda y reasignar: sistema; aceptar: el repartidor, usuario) y el
-- disparador de driver_profiles al activar (corre detrás de quien ya declaró).
-- compatible: misma firma y mismo resultado para quien declara; la app anterior llamaba al despacho sin declarar, así que en una vuelta atrás de la
-- app esta migración se vuelve atrás también (las tres con su cuerpo de 0272, security definer, sin la primera línea). Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function acceso_exigir_lectura(p_usuario uuid, p_que text) returns void language plpgsql stable set search_path = public, pg_temp as $$
begin
  if not (acceso_es_dueno() or acceso_ve_todo() or (p_usuario is not null and acceso_usuario() is not distinct from p_usuario)) then
    raise exception 'acceso: % la llama solo la persona (lo suyo), el equipo o el sistema (declarado en esta transacción)', p_que using errcode = '42501';
  end if;
end $$;

create or replace function driver_antecedentes_vigentes(u uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_antecedentes_vigentes');
  return coalesce((select c.status = 'clear' and c.renew_due >= hoy_en_ciudad(c.city_id)
                     from driver_background_checks c where c.user_id = u and c.completed_at is not null order by c.id desc limit 1), false);
end $$;

create or replace function driver_documentos_vigentes(u uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_documentos_vigentes');
  return (select count(distinct d.kind) = 3 from driver_documents d
           where d.user_id = u and d.status = 'approved' and d.kind in ('license', 'insurance', 'registration') and d.expires_on >= hoy_en_ciudad(d.city_id));
end $$;

create or replace function driver_papeles_falta(u uuid) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_papeles_falta');
  return coalesce(
    (select 'papeles:' || k from unnest(array['license', 'insurance', 'registration']) with ordinality t(k, n)
      where not exists (select 1 from driver_documents d where d.user_id = u and d.kind = t.k and d.status = 'approved' and d.expires_on >= hoy_en_ciudad(d.city_id))
      order by t.n limit 1),
    case when not driver_antecedentes_vigentes(u) then 'antecedentes' end,
    case when not exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused) then 'pagos' end);
end $$;

-- Los permisos no cambian con «create or replace» (0391: solo la app y el dueño); se repiten por claridad.
revoke execute on function driver_antecedentes_vigentes(uuid), driver_documentos_vigentes(uuid), driver_papeles_falta(uuid) from public;
grant execute on function driver_antecedentes_vigentes(uuid), driver_documentos_vigentes(uuid), driver_papeles_falta(uuid) to tolatino_app;

select tolatino_privilegios();

commit;
