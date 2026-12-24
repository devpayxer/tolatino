-- Seguridad · S-99. Abrir un caso reservado con su motivo: break_glass (0140) admite más clases que la ayuda. Cada apertura es de UNA persona del equipo y de UN caso, dura 10 minutos
-- (la tabla no deja pasar de 30) y solo se inserta: ni se cambia ni se borra. Las clases son las de lib/sistema/vidrio.ts (CLASES_CASO), con su permiso y su ciudad.
-- La base comprueba además que quien abre es del equipo y puede actuar en esa clase (editar o aprobar), no solo verla: la misma regla que lib/delicado-equipo.ts puedeAbrirCaso().
-- Repetible: dos veces deja lo mismo.
-- compatible: la lista solo se amplía y la app anterior solo escribe 'help_request', que sigue en ella; la tabla es chica (una fila por apertura). Con la app anterior, un rol que
-- solo mira deja de abrir; los demás no lo notan.
-- Vuelta atrás: no hace falta para que la app anterior funcione.
begin;
set local lock_timeout = '5s';
alter table break_glass drop constraint if exists break_glass_target_kind_check;
alter table break_glass add constraint break_glass_target_kind_check
  check (target_kind in ('help_request', 'support_case', 'dispute', 'chat_thread', 'compa_conversation', 'operation', 'ticket'));

create or replace function break_glass_puede() returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from staff_members m join role_permissions p on p.role = m.role and p.allowed and p.action in ('editar', 'aprobar')
     where m.user_id = new.staff_id and m.status = 'active'
       and p.section = any (case new.target_kind
         when 'help_request' then array['colas', 'sop'] when 'support_case' then array['sop', 'tx', 'colas'] when 'dispute' then array['colas'] when 'chat_thread' then array['colas']
         when 'compa_conversation' then array['compa'] when 'operation' then array['tx', 'colas'] when 'ticket' then array['evt'] else array[]::text[] end)) then
    raise exception 'break_glass: solo abre un caso quien puede actuar en el' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists break_glass_puede on break_glass;
create trigger break_glass_puede before insert on break_glass for each row execute function break_glass_puede();

-- Si un cobro es de un negocio o de un servicio reservado (de una conversación lo dice hilo_reservado, 1261): solo sí o no, para tapar la auditoría. Corre como el dueño porque payments solo deja ver
-- las filas a quien declara quién pide; sin esto, quien lee la auditoría sin declararlo vería «no». Lo que no existe cuenta como reservado.
create or replace function cobro_reservado(p_cobro bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select coalesce((select coalesce(o.details->>'neutro', '') = 'true' or (o.business_id is not null and negocio_delicado(o.business_id)) from operations o where o.id = p.operation_id), p.business_id is not null and negocio_delicado(p.business_id))
    from payments p where p.id = p_cobro), true)
$$;
-- Si la foto de un mensaje es de una conversación reservada (hilo_reservado, 1261). La que no está en ningún mensaje: no.
create or replace function foto_de_hilo_reservada(p_foto uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select hilo_reservado(m.thread_id) from chat_messages m where m.media_id = p_foto order by m.id limit 1), false)
$$;
revoke execute on function cobro_reservado(bigint) from public;
revoke execute on function foto_de_hilo_reservada(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function cobro_reservado(bigint), foto_de_hilo_reservada(uuid) to tolatino_app; end if;
end $$;
select tolatino_privilegios();
commit;
