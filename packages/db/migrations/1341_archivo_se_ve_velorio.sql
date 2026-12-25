-- 1341 · 24 dic · archivo_se_ve conoce la foto de un aviso de velorio («wake», 1029): es de destino privado (nunca usa n/; la entrega su ruta, con el permiso de la familia), como las de una
--   cita o un viaje. Es la función de la 1130 con ese tipo, y nada más. Quien la cambie, parte de aquí. Al final, dos objetos que quedan iguales en toda base (estado_negocio y el tipo de dueño de un archivo).
-- compatible: misma respuesta que antes (sin regla, «se ve»). Vuelta atrás: la función de la 1130. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function archivo_se_ve(p_tipo text, p_id text) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v boolean;
begin
  case p_tipo
    when 'business', 'logo' then return archivo_negocio_se_ve(p_id);
    when 'item' then select i.status = 'live' and i.removed_at is null and archivo_negocio_se_ve(i.business_id) into v from items i where i.id = entero_o_nulo(p_id);
    when 'member' then select m.status = 'active' and m.hidden_by_admin is null and archivo_negocio_se_ve(m.business_id) into v from business_members m where m.id = uuid_o_nulo(p_id);
    when 'review' then select r.status = 'visible' and archivo_negocio_se_ve(r.business_id) into v from reviews r where r.id = entero_o_nulo(p_id);
    when 'post' then select p.status <> 'removed' and p.hidden_at is null and archivo_negocio_se_ve(p.business_id) into v from business_posts p where p.id = entero_o_nulo(p_id);
    when 'event' then select e.status <> 'rejected' and e.hidden_at is null and archivo_negocio_se_ve(e.business_id) into v from events e where e.id = entero_o_nulo(p_id);
    when 'com_post' then select p.status = 'visible' into v from com_posts p where p.id = entero_o_nulo(p_id);
    -- Una suspensión con fecha termina sola (cuenta_estado): cuenta como visible.
    when 'cuenta' then select u.status in ('active', 'muted', 'suspended') into v from users u where u.id = uuid_o_nulo(p_id);
    -- La portada de una categoría la ve todo el mundo; las de destino privado (cita, ayuda, mensaje, viaje…) no usan n/: si queda una de antes, la mueve
    -- su propio barrido (lib/fotos-privadas.ts › barrerPrivadas), que también cambia las direcciones de operations.details.preFotos.
    when 'category', 'dm', 'chat', 'delivery', 'help', 'support', 'claim', 'appointment', 'estimate_line', 'request', 'line', 'trip', 'wake' then return true;
    -- Lo retenido de un video nunca usa n/ y no se ve.
    when 'video', 'papel' then return false;
    else return true;
  end case;
  return coalesce(v, true);
end $$;
revoke execute on function archivo_se_ve(text, text) from public;

-- 25 dic · Dos objetos que nacen en migraciones con número menor que otras ya servidas: aquí quedan iguales en una base servida y en una desde cero.
-- (a) estado_negocio (0782 y 0807): el estado de su dirección comprobada; sin él, el de su ciudad.
create or replace function estado_negocio(p_business text) returns text language sql stable as $$
  select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business
$$;
comment on function estado_negocio(text) is 'El estado (PA, NJ…) donde está el negocio: el de su dirección comprobada o, sin él, el de su ciudad.';
grant execute on function estado_negocio(text) to tolatino_app;
select tolatino_privilegios();

-- (b) media_owner_kind_check (1029 y 1130): conoce el video, el papel y el velorio. Al final y sin validar aquí, como en ellas: el candado de media dura lo mínimo.
do $$ declare d text; k text; falta text := ''; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'media_owner_kind_check' and conrelid = 'media'::regclass;
  if d is null then raise exception '1341: no existe el check media_owner_kind_check'; end if;
  foreach k in array array['video', 'papel', 'wake'] loop
    if position(quote_literal(k) in d) = 0 then falta := falta || quote_literal(k) || '::text, '; end if;
  end loop;
  if falta = '' then return; end if;
  execute 'alter table media drop constraint media_owner_kind_check, add constraint media_owner_kind_check ' || replace(replace(d, ' NOT VALID', ''), 'ARRAY[', 'ARRAY[' || falta) || ' not valid';
end $$;
commit;
