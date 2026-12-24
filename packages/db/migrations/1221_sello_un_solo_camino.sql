-- 23 dic (Seguridad · S-54) · El sello «Verificado» sale solo de una solicitud aprobada con las tres comprobaciones (existe en su ciudad, quien pide lo
-- representa, la página dice la verdad), en la misma transacción. Lo exige la base al rol de la app: ninguna acción nueva puede saltárselo. La semilla y
-- las migraciones (el dueño de la base) no pasan por aquí. Lo que ya tenía el sello no cambia; quitarlo, tampoco.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
create or replace function verification_requests_tres() returns trigger language plpgsql as $$
begin
  if 'tolatino_app' in (session_user, current_user) and new.status = 'ok' and (tg_op = 'INSERT' or old.status is distinct from 'ok' or old.checks is distinct from new.checks)
     and not (new.reviewed_by is not null and new.decided_at is not null
              and new.checks @> '{"existe": true, "representa": true, "coincide": true}'::jsonb) then
    raise exception 'sello_tres_comprobaciones: una solicitud se aprueba con las tres comprobaciones y quién las hizo';
  end if;
  return new;
end $$;
drop trigger if exists verification_requests_tres on verification_requests;
create trigger verification_requests_tres before insert or update on verification_requests for each row execute function verification_requests_tres();

create or replace function business_sello_antes() returns trigger language plpgsql as $$
begin
  if 'tolatino_app' in (session_user, current_user) and new.verified and (tg_op = 'INSERT' or not old.verified)
     and not exists (select 1 from verification_requests v where v.business_id = new.business_id and v.status = 'ok' and v.reviewed_by is not null and v.decided_at = now()
                        and v.checks @> '{"existe": true, "representa": true, "coincide": true}'::jsonb) then
    raise exception 'sello_sin_solicitud: el sello se da al aprobar su solicitud con las tres comprobaciones';
  end if;
  return new;
end $$;
drop trigger if exists business_sello_antes on business_stats_cache;
create trigger business_sello_antes before insert or update of verified on business_stats_cache for each row execute function business_sello_antes();
select tolatino_privilegios();
commit;
