-- 23 dic (Seguridad · S-55) · Quién del equipo abrió la ficha de una persona, un caso de Soporte o un caso de las colas, y cuándo. Una fila por apertura:
-- la misma persona del equipo sobre lo mismo no se vuelve a anotar hasta pasados lectura_equipo_min minutos (cambiar de pestaña o decidir no suma filas).
-- Solo inserción; lo único que sale es lo que ya pasó su retención (retener_lecturas_meses, por confirmar con el abogado), y solo por su función.
-- compatible: todo es nuevo (tabla, funciones, dos claves de configuración); la app anterior no las lee.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
create table if not exists staff_reads (
  id         bigint generated always as identity primary key,
  staff_id   uuid not null references users (id),
  kind       text not null check (kind in ('user', 'support_case', 'case')),
  target_id  text not null check (char_length(target_id) between 1 and 64),
  city_id    text references cities (id),
  at         timestamptz not null default now()
);
create index if not exists staff_reads_cosa on staff_reads (kind, target_id, at desc);
create index if not exists staff_reads_quien on staff_reads (staff_id, at desc);
create index if not exists staff_reads_at on staff_reads (at);

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('retener_lecturas_meses', 6, 84, 24, '{"es":"meses","en":"months"}', 'retencion', '{"es":"Quién del equipo abrió una ficha o un caso","en":"Who on the team opened a profile or a case"}',
    '{"es":"El registro de aperturas (quién, qué y cuándo) se borra pasado este tiempo. El plazo está por confirmar con el abogado.","en":"The record of openings (who, what and when) is deleted after this time. The period is pending confirmation with the lawyer."}',
    true, null, null, 908),
  ('lectura_equipo_min', 5, 240, 30, '{"es":"minutos","en":"minutes"}', 'retencion', '{"es":"Una apertura cuenta otra vez después de","en":"An opening counts again after"}',
    '{"es":"Si la misma persona del equipo vuelve a abrir lo mismo antes de este tiempo, es la misma apertura.","en":"If the same team member opens the same thing again before this time, it is the same opening."}',
    true, null, null, 909)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section,
  label = excluded.label, help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

create or replace function staff_reads_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then raise exception 'staff_reads es solo de inserción'; end if;
  if tg_op = 'DELETE' then
    if coalesce(current_setting('tl.retencion', true), '') = 'lecturas' and old.at < now() - make_interval(months => cfg_int('retener_lecturas_meses')) then return old; end if;
    raise exception 'staff_reads es solo de inserción (solo sale lo que ya pasó su retención)';
  end if;
  new.at := now();
  return new;
end $$;
drop trigger if exists staff_reads_antes on staff_reads;
create trigger staff_reads_antes before insert or update or delete on staff_reads for each row execute function staff_reads_antes();

-- Anota la apertura. Devuelve true si dejó fila y false si es la misma apertura de hace un momento. El candado es de esa persona sobre esa cosa.
create or replace function anotar_lectura(p_staff uuid, p_kind text, p_target text, p_city text) returns boolean language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('lectura:' || p_staff || ':' || p_kind || ':' || p_target, 0));
  if exists (select 1 from staff_reads r where r.kind = p_kind and r.target_id = p_target and r.staff_id = p_staff and r.at > now() - make_interval(mins => cfg_int('lectura_equipo_min'))) then return false; end if;
  insert into staff_reads (staff_id, kind, target_id, city_id) values (p_staff, p_kind, p_target, p_city);
  return true;
end $$;

create or replace function lecturas_retener(lim int default 5000) returns int language plpgsql as $$
declare n int;
begin
  perform set_config('tl.retencion', 'lecturas', true);
  with d as (delete from staff_reads where id in (select id from staff_reads where at < now() - make_interval(months => cfg_int('retener_lecturas_meses')) order by at limit lim) returning 1)
  select count(*) into n from d;
  perform set_config('tl.retencion', '', true);
  return n;
end $$;
select tolatino_privilegios();
commit;
