-- 0464 · Seguridad · S-08 (9al-13, constancia RAMP del alcohol) · Decisión del fundador (14 dic): la constancia que estuvo APROBADA y después se retiró
-- (el negocio la retira, el equipo la revoca o una renovación la reemplaza) guarda su foto 1 año (365 días) desde que se retiró. Las rechazadas, las
-- vencidas (expired) y las retiradas que nunca se aprobaron (retiradas en revisión) siguen con sus 30 días (alcohol_ramp_retener, 0451).
-- (1) alcohol_ramp_retener_aprobada(): 365 días.
-- (2) alcohol_ramp_purga_desde(estado, revisada_por, desde, revisada, creada): desde cuándo se purga una constancia que ya no vale (la fecha en que dejó
--     de valer más su plazo). «Estuvo aprobada» sale de la fila: una retirada con reviewed_by la aprobó el equipo (reviewed_by y reviewed_at los ponen
--     solo alcohol_ramp_revisar al aprobar o al rechazar, y la rechazada nunca pasa a retirada; la retirada en revisión no los tiene). El plazo va en
--     segundos (sin días de calendario): el resultado no depende de la zona horaria de la sesión, y por eso la función es inmutable y sirve de índice.
--     Llama a los plazos con «public.»: el índice la corre también con search_path vacío (autovacuum, pg_restore).
-- (3) alcohol_ramp_por_purgar y alcohol_ramp_purgada (las de 0451, igual salvo el plazo): miran alcohol_ramp_purga_desde(…) < now(); la segunda lo
--     vuelve a mirar con la fila tomada. Índice parcial por la fecha de purga: el barrido no recorre las retiradas que todavía esperan su año.
-- compatible: dos funciones nuevas, un índice nuevo y dos funciones reemplazadas con la misma firma y el mismo contrato (solo cambia el plazo de un caso);
-- la app anterior llama igual. Volver atrás: nada se borra; el índice de 0451 queda.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- Los plazos (este y alcohol_ramp_retener) sostienen el índice driver_alcohol_certs_purga: cambiar cualquiera exige «reindex index driver_alcohol_certs_purga» en la misma migración.
create or replace function alcohol_ramp_retener_aprobada() returns interval language sql immutable as $$ select interval '365 days' $$;

create or replace function alcohol_ramp_purga_desde(p_status text, p_reviewed_by uuid, p_ended_at timestamptz, p_reviewed_at timestamptz, p_created_at timestamptz)
  returns timestamptz language sql immutable parallel safe set search_path = public, pg_temp as $$
  select coalesce(p_ended_at, p_reviewed_at, p_created_at)
       + make_interval(secs => extract(epoch from case when p_status = 'withdrawn' and p_reviewed_by is not null then public.alcohol_ramp_retener_aprobada()
                                                       else public.alcohol_ramp_retener() end)::double precision)
$$;

create index if not exists driver_alcohol_certs_purga on driver_alcohol_certs (alcohol_ramp_purga_desde(status, reviewed_by, ended_at, reviewed_at, created_at), id)
  where purged_at is null and status in ('rejected', 'withdrawn', 'expired');

-- Las que esperan su purga (la que vence antes primero), sin las ya vistas en esta vuelta del barrido.
create or replace function alcohol_ramp_por_purgar(p_n integer, p_vistos bigint[]) returns table (id bigint, object_key text)
  language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('alcohol_ramp_por_purgar'); -- el barrido
  return query
    select r.id, r.object_key from driver_alcohol_certs r
     where r.purged_at is null and r.status in ('rejected', 'withdrawn', 'expired')
       and alcohol_ramp_purga_desde(r.status, r.reviewed_by, r.ended_at, r.reviewed_at, r.created_at) < now()
       and not (r.id = any(coalesce(p_vistos, '{}')))
     order by alcohol_ramp_purga_desde(r.status, r.reviewed_by, r.ended_at, r.reviewed_at, r.created_at), r.id
     limit least(greatest(coalesce(p_n, 200), 1), 200);
end $$;

-- El archivo ya salió del almacén: la fila queda purgada (con el plazo y el estado vueltos a mirar, con la fila tomada) y su renglón de auditoría.
create or replace function alcohol_ramp_purgada(p_cert bigint) returns boolean
  language plpgsql security definer set search_path = public, pg_temp as $$
declare r driver_alcohol_certs;
begin
  perform acceso_exigir_sistema('alcohol_ramp_purgada'); -- el barrido
  select * into r from driver_alcohol_certs where id = p_cert for update;
  if r.id is null or r.purged_at is not null or r.status not in ('rejected', 'withdrawn', 'expired')
     or alcohol_ramp_purga_desde(r.status, r.reviewed_by, r.ended_at, r.reviewed_at, r.created_at) >= now() then
    return false;
  end if;
  perform set_config('tl.alc_ramp', '1', true);
  update driver_alcohol_certs set purged_at = now() where id = r.id;
  perform set_config('tl.alc_ramp', '0', true);
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after)
    values ('system', null, 'repartidor.ramp.purgar', 'user', r.user_id::text, r.city_id, null,
            jsonb_build_object('archivo', 'borrado del almacén', 'estado', r.status, 'ref', jsonb_build_object('constancia', r.id, 'negocio', r.business_id)));
  return true;
end $$;

revoke execute on function alcohol_ramp_por_purgar(integer, bigint[]), alcohol_ramp_purgada(bigint) from public;
grant execute on function alcohol_ramp_por_purgar(integer, bigint[]), alcohol_ramp_purgada(bigint) to tolatino_app;

select tolatino_privilegios();

commit;
