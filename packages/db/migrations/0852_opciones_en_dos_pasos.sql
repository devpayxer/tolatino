-- 0852 · 23 dic · C-6, pieza 4 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 4, 8 y 9). option_groups.options sigue siendo la misma lista; cada opción puede traer además:
--   · max (2 a 20): cuántas veces se puede elegir. Sin él, una.   · sub (id de otro grupo del MISMO negocio): la opción abre ese grupo.   · dietary: lo que la opción lleva o es (0850).
-- El disparador impide lo que la función del precio no sabría cobrar: un grupo de otro negocio o quitado, él mismo, dos niveles, y «sub» con «max» (la que abre otro grupo se elige una
-- vez). Solo mira opciones que traen algo de esto: lo que ya existe no cambia.
-- compatible: la app anterior nunca escribe estas claves; sus altas y cambios pasan sin tocar.
-- Vuelta atrás: drop trigger option_groups_pasos on option_groups. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function option_groups_pasos() returns trigger language plpgsql as $$
declare
  o jsonb;
  destino bigint;
  con_sub boolean := false;
begin
  if new.removed_at is not null or jsonb_typeof(new.options) <> 'array' then return new; end if;
  for o in select value from jsonb_array_elements(new.options) loop
    if o ? 'max' and not (jsonb_typeof(o->'max') = 'number' and (o->>'max') ~ '^([2-9]|1[0-9]|20)$') then
      raise exception 'el máximo de una opción va de 2 a 20' using errcode = '23514', constraint = 'option_groups_pasos_max';
    end if;
    if o ? 'dietary' and not dietary_ok(o->'dietary') then
      raise exception 'lo que lleva la opción se contradice' using errcode = '23514', constraint = 'option_groups_pasos_dietary';
    end if;
    if o ? 'sub' then
      if jsonb_typeof(o->'sub') <> 'string' or (o->>'sub') !~ '^[0-9]{1,18}$' or o ? 'max' then
        raise exception 'la opción que abre otro grupo se elige una vez' using errcode = '23514', constraint = 'option_groups_pasos_sub';
      end if;
      con_sub := true;
    end if;
  end loop;
  if not con_sub then return new; end if;
  -- Dos cambios a la vez (A abre B, B abre C) no se cuelan: los grupos que abren otros van de uno en uno por negocio.
  perform pg_advisory_xact_lock(hashtextextended('grupos-pasos:' || new.business_id, 0));
  for destino in select distinct (value->>'sub')::bigint from jsonb_array_elements(new.options) where value ? 'sub' loop
    if destino = new.id or not exists (select 1 from option_groups g where g.id = destino and g.business_id = new.business_id and g.removed_at is null
        and not jsonb_path_exists(g.options, '$[*].sub')) then
      raise exception 'ese grupo no se puede abrir desde una opción' using errcode = '23514', constraint = 'option_groups_pasos_sub';
    end if;
  end loop;
  if exists (select 1 from option_groups g where g.business_id = new.business_id and g.removed_at is null and g.id <> new.id
      and jsonb_path_exists(g.options, '$[*] ? (@.sub == $yo)', jsonb_build_object('yo', new.id::text))) then
    raise exception 'este grupo ya lo abre otra opción: no puede abrir otro' using errcode = '23514', constraint = 'option_groups_pasos_sub';
  end if;
  return new;
end $$;
drop trigger if exists option_groups_pasos on option_groups;
create trigger option_groups_pasos before insert or update of options, business_id, removed_at on option_groups for each row execute function option_groups_pasos();

select tolatino_privilegios();

commit;
