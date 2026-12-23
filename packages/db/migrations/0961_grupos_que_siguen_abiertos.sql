-- 0961 · 23 dic · Cursos (Cu-1a, S1): un grupo por mes o por semana SIGUE ABIERTO hasta que la escuela lo cierra. Antes el barrido lo daba por
--   terminado al día siguiente de empezar: desaparecía del panel y se podía entrar sin grupo y sin tope de cupos.
--   class_groups.ongoing lo pone la base (disparador class_groups_sigue), no quien escribe: inscripciones por mes o semana sin fecha de fin.
--   Un grupo que sigue nunca está «empezado»: está abierto, cerrado o cancelado. En un campamento cada semana es una fecha: termina a los 7 días.
-- Reparación (solo la primera vez que corre): vuelven a abrirse los que cerró el barrido, no los que cerró la escuela; las inscripciones vivas que
--   entraron sin grupo pasan al único grupo abierto de su clase si hay cupo, y las demás quedan marcadas (details.sin_grupo) para que la escuela decida.
-- compatible: una columna con valor por defecto; con el código anterior la base ya mantiene abierto el grupo. Vuelta atrás: quitar el disparador
--   class_groups_sigue; la columna puede quedarse. Repetible: la segunda vez no repara nada.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create temp table _m0961 on commit drop as
  select not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'class_groups' and column_name = 'ongoing') as primera;

alter table class_groups add column if not exists ongoing boolean not null default false;
comment on column class_groups.ongoing is 'Sigue abierto hasta que el lugar lo cierra (por mes o por semana, sin fecha de fin). Lo pone el disparador class_groups_sigue.';

create or replace function class_groups_sigue() returns trigger language plpgsql set search_path = public as $$
declare k text; tipo text;
begin
  if new.purpose = 'insc' and new.ends_on is null and new.item_id is not null then
    select i.svc_kind, tipo_negocio(b.category_id, b.subcategory_ids) into k, tipo from items i join businesses b on b.id = i.business_id where i.id = new.item_id;
    if k = 'semana' and tipo = 'camp' then new.ends_on := new.starts_on + 6; k := null; end if;
  end if;
  new.ongoing := coalesce(k in ('mes', 'semana'), false);
  if new.ongoing and new.status = 'started' then new.status := 'open'; end if;
  return new;
end $$;
drop trigger if exists class_groups_sigue on class_groups;
create trigger class_groups_sigue before insert or update of status, ends_on, starts_on, item_id, purpose, ongoing on class_groups for each row execute function class_groups_sigue();

-- Los que cerró la escuela: los cerró el mismo día en que empezaron (el barrido cierra pasada esa medianoche) o terminó a
--   todos sus inscritos (terminar a una sola persona no es cerrar el grupo).
create temp table _cerro_la_escuela on commit drop as
  select g.id from class_groups g join cities c on c.id = g.city_id
   where g.purpose = 'insc' and g.status = 'finished' and g.ends_on is null
     and ((g.updated_at at time zone c.timezone)::date <= g.starts_on
       or (not exists (select 1 from operations v where v.kind = 'enrollment' and v.business_id = g.business_id and v.details->>'group_id' = g.id::text
                         and v.status = 'confirmed' and coalesce(v.status_detail, '') <> 'cancel_req')
           and exists (select 1 from operations o join operation_events e on e.operation_id = o.id and e.kind in ('insc_done', 'insc_cert') and e.actor = 'member'
                   where o.kind = 'enrollment' and o.business_id = g.business_id and o.details->>'group_id' = g.id::text)));

-- El disparador hace el resto: ongoing, el fin de la semana de campamento y «empezado» → abierto.
update class_groups g set status = case when g.status = 'finished' and not exists (select 1 from _cerro_la_escuela x where x.id = g.id) then 'started' else g.status end, updated_at = now()
  from items i where i.id = g.item_id and g.purpose = 'insc' and g.ends_on is null and g.status <> 'cancelled' and i.svc_kind in ('mes', 'semana') and (select primera from _m0961);

-- La semana de campamento: su fin va también en las inscripciones vivas.
update operations o set details = o.details || jsonb_build_object('ends_on', g.ends_on::text), updated_at = now()
  from class_groups g where (select primera from _m0961) and o.kind = 'enrollment' and o.status in ('pending', 'change_proposed', 'confirmed') and o.details->>'k' = 'semana'
   and o.business_id = g.business_id and o.details->>'group_id' = g.id::text and not g.ongoing and g.ends_on is not null and o.details->>'ends_on' is null;

-- Quien tiene propuesto «otro grupo» no entra aquí: su cupo ya está apartado en ese grupo.
do $$
declare o record; n int; gid bigint;
begin
  if not (select primera from _m0961) then return; end if;
  for o in select p.id, p.business_id, (p.details->>'item_id')::bigint as item from operations p
            where p.kind = 'enrollment' and p.status in ('pending', 'change_proposed', 'confirmed') and p.details->>'k' in ('mes', 'semana')
              and p.details->>'group_id' is null and p.details->>'band_id' is null and p.details->>'alt_group_id' is null and p.details->>'item_id' ~ '^\d{1,18}$'
              and exists (select 1 from class_groups g where g.item_id = (p.details->>'item_id')::bigint and g.purpose = 'insc')
            order by p.id for update loop
    select count(*), min(g.id) into n, gid from class_groups g where g.item_id = o.item and g.business_id = o.business_id and g.purpose = 'insc' and g.ongoing and g.status = 'open';
    if n = 1 then
      update class_groups set seats_booked = seats_booked + 1, updated_at = now() where id = gid and seats_outside + seats_booked < seats_total;
      if not found then n := 0; end if;
    end if;
    if n = 1 then
      update operations p set details = p.details || jsonb_build_object('group_id', g.id::text, 'group', g.label, 'dows', to_jsonb(g.dows), 'start_min', g.start_min, 'starts_on', coalesce(p.details->>'starts_on', g.starts_on::text)), updated_at = now()
        from class_groups g where g.id = gid and p.id = o.id;
    else
      update operations set details = details || '{"sin_grupo": true}'::jsonb, updated_at = now() where id = o.id;
    end if;
  end loop;
end $$;

alter table class_groups drop constraint if exists class_groups_sigue_check;
alter table class_groups add constraint class_groups_sigue_check check (not (ongoing and (ends_on is not null or status = 'started')));
select tolatino_privilegios();
commit;
