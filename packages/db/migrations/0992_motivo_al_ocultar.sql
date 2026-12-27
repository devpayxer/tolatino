-- 0992 · 23 dic (decisión IS) · Seguridad · S-46 · Con qué motivo ocultó algo el equipo de To'Latino.
--   · hidden_cause: 'seguridad' (seguridad o posible estafa) u 'otra' (fotos, datos incompletos, repetido…). Lo elige una persona del equipo al ocultar; el texto del
--     motivo sigue en su columna de siempre. Nulo: no está oculto, se ocultó antes de esta migración, o es un artículo en
--     pausa (del dueño, del equipo o de un reporte que aún no miró nadie): en todos esos casos, quien lo lea no cancela ni retiene nada por él.
--   · Está en lo que el equipo puede ocultar: el negocio, el evento, el artículo (plato, producto, servicio, propiedad, carro), la persona del equipo y la vacante.
--   · Al volver a mostrarse se vacía sola (la base, no cada pantalla). Pasar un negocio de oculto a suspendido o cerrado la conserva.
-- Aquí solo nace el dato: lo que pasa con lo pendiente lo hace cada motor.
--
-- compatible: columnas nuevas y vacías que la app anterior no lee ni escribe. Repetible.
-- Vuelta atrás: quitar los disparadores *_causa_oculto; las columnas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table businesses add column if not exists hidden_cause text;
alter table events add column if not exists hidden_cause text;
alter table items add column if not exists hidden_cause text;
alter table business_members add column if not exists hidden_cause text;
alter table job_postings add column if not exists hidden_cause text;

create or replace function causa_oculto() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare f jsonb := to_jsonb(new); oculto boolean;
begin
  if new.hidden_cause not in ('seguridad', 'otra') then
    raise exception 'hidden_cause: seguridad u otra' using errcode = '23514';
  end if;
  oculto := case
    when tg_table_name = 'businesses' then f->>'status' in ('hidden', 'suspended', 'closed')
    when tg_table_name in ('events', 'job_postings') then f->>'hidden_at' is not null
    when tg_table_name = 'business_members' then f->>'hidden_by_admin' is not null
    else f->>'status' = 'hidden' end;
  if not coalesce(oculto, false) then new.hidden_cause := null; end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['businesses', 'events', 'items', 'business_members', 'job_postings'] loop
    execute format('drop trigger if exists %I on %I', t || '_causa_oculto', t);
    execute format('create trigger %I before insert or update on %I for each row when (new.hidden_cause is not null) execute function causa_oculto()', t || '_causa_oculto', t);
  end loop;
end $$;

revoke execute on function causa_oculto() from public;
select tolatino_privilegios();
commit;
