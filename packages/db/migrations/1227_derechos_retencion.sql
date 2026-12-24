-- 1227 · 24 dic (carril Confianza, pieza 2) · La marca de retención de lo ocultado por un aviso de derechos de autor (dmca_items.held). Mientras está puesta, la BASE
-- no deja que se vuelva a mostrar por ningún camino (apelar, decidir una apelación, «Restaurar» de la 360, una revisión automática) ni que se borre o se purgue
-- mientras el caso viva. Solo la quita el cierre del aviso (una persona, con su motivo) o la contranotificación con su plazo cumplido.
-- compatible: los disparadores solo miran filas con la marca (no hay ninguna hasta que la app nueva acepte un aviso); la app anterior sigue igual.
-- Vuelta atrás: drop trigger derechos_retencion en las ocho tablas, derechos_no_apela en appeals y dmca_items_antes en dmca_items; drop de las funciones derechos_*
--   de este archivo y dmca_items_antes().
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- El número del aviso que retiene algo (null = nada lo retiene).
create or replace function derechos_retenido(p_kind text, p_id text) returns text language sql stable set search_path = public, pg_temp as $$
  select n.number from dmca_items i join dmca_notices n on n.id = i.notice_id where i.held and i.kind = p_kind and i.target_id = p_id order by i.id limit 1 $$;
-- …y si además el caso sigue vivo (no se purga).
create or replace function derechos_caso_vivo(p_kind text, p_id text) returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from dmca_items i join dmca_notices n on n.id = i.notice_id where i.held and i.kind = p_kind and i.target_id = p_id and n.closed_at is null) $$;
-- ¿Algo de esta cuenta está retenido en un caso vivo? Su purga espera a que el caso se cierre (dmca_contestar_dias o lo que dure la contranotificación).
create or replace function derechos_retiene_cuenta(p_user uuid) returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from dmca_items i join dmca_notices n on n.id = i.notice_id where i.held and n.closed_at is null and i.user_id = any ((select sus_cuentas(cuenta_que_queda(p_user)))::uuid[])) $$;

create or replace function derechos_retencion() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare k text := tg_argv[0]; num text;
begin
  if tg_op = 'DELETE' then
    if derechos_caso_vivo(k, old.id::text) then raise exception 'derechos_retenido: lo guarda el aviso % mientras su caso siga abierto', derechos_retenido(k, old.id::text) using errcode = 'TL512'; end if;
    return old;
  end if;
  if tg_argv[1] = 'purga' then
    if derechos_caso_vivo(k, new.id::text) then raise exception 'derechos_retenido: lo guarda el aviso % mientras su caso siga abierto', derechos_retenido(k, new.id::text) using errcode = 'TL512'; end if;
    return new;
  end if;
  num := derechos_retenido(k, new.id::text);
  if num is not null then raise exception 'derechos_retenido: lo oculta el aviso de derechos de autor %', num using errcode = 'TL512'; end if;
  return new;
end $$;

do $$
declare x record;
begin
  for x in select * from (values
      ('com_posts', 'com_post', $q$new.status = 'visible' and old.status is distinct from 'visible'$q$), ('com_comments', 'com_comment', $q$new.status = 'visible' and old.status is distinct from 'visible'$q$),
      ('post_comments', 'post_comment', $q$new.status = 'visible' and old.status is distinct from 'visible'$q$), ('reviews', 'review', $q$new.status = 'visible' and old.status is distinct from 'visible'$q$),
      ('media', 'media', $q$new.status = 'visible' and old.status is distinct from 'visible'$q$), ('business_posts', 'post', $q$new.hidden_at is null and old.hidden_at is not null$q$),
      ('job_postings', 'job', $q$new.hidden_at is null and old.hidden_at is not null$q$), ('events', 'event', $q$new.hidden_at is null and old.hidden_at is not null$q$),
      ('items', 'item', $q$new.status = 'live' and new.removed_at is null and (old.status is distinct from 'live' or old.removed_at is not null)$q$)) as v (t, k, cond) loop
    execute format('drop trigger if exists derechos_retencion on %I', x.t);
    execute format('create trigger derechos_retencion before update on %I for each row when (%s) execute function derechos_retencion(%L, %L)', x.t, x.cond, x.k, 'mostrar');
    execute format('drop trigger if exists derechos_no_borrar on %I', x.t);
    execute format('create trigger derechos_no_borrar before delete on %I for each row execute function derechos_retencion(%L, %L)', x.t, x.k, 'borrar');
  end loop;
end $$;
drop trigger if exists derechos_no_purgar on media;
create trigger derechos_no_purgar before update on media for each row when (new.purged_at is not null and old.purged_at is null) execute function derechos_retencion('media', 'purga');

-- Lo retenido no se apela (se contesta con la contranotificación).
create or replace function derechos_no_apela() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if derechos_retenido(new.target_kind, new.target_id) is not null then raise exception 'apelar: lo oculta un aviso de derechos de autor; se contesta desde su aviso' using errcode = 'TL512'; end if;
  return new;
end $$;
drop trigger if exists derechos_no_apela on appeals;
create trigger derechos_no_apela before insert on appeals for each row execute function derechos_no_apela();

-- Lo señalado: la marca se quita solo con una contranotificación ya vuelta a mostrar (dmca_counters la frena antes de su plazo) o por una persona del equipo.
create or replace function dmca_items_antes() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'lo señalado en un aviso no se borra'; end if;
  if (new.notice_id, new.city_id, new.path, new.created_at) is distinct from (old.notice_id, old.city_id, old.path, old.created_at) then raise exception 'lo señalado en un aviso no cambia'; end if;
  if (new.kind, new.target_id) is distinct from (old.kind, old.target_id) and not (old.kind = 'page' and old.status = 'reported') then raise exception 'lo señalado en un aviso no cambia'; end if;
  if old.status = 'restored' and new is distinct from old then raise exception 'lo que ya se volvió a mostrar no cambia'; end if;
  if old.held and not new.held and old.status = 'hidden' then
    if new.status <> 'restored' or new.released_at is null then raise exception 'la marca se quita al volver a mostrarlo'; end if;
    if new.release_why = 'contra' then
      if not exists (select 1 from dmca_counters c where c.id = old.counter_id and c.status = 'restored') then raise exception 'la contranotificación todavía no deja volver a mostrarlo'; end if;
    elsif new.released_by is null then raise exception 'levantar un aviso dice quién lo decidió'; end if;
  end if;
  return new;
end $$;
drop trigger if exists dmca_items_antes on dmca_items;
create trigger dmca_items_antes before update or delete on dmca_items for each row execute function dmca_items_antes();

-- Reincidencia: cuántos avisos ACEPTADOS y no revertidos tiene una persona (con sus cuentas juntadas) o un negocio en dmca_reincidencia_meses. Un aviso cuenta
-- una vez, aunque señale varias cosas.
create or replace function derechos_reincidencia(p_user uuid, p_negocio text) returns int language sql stable set search_path = public, pg_temp as $$
  select count(distinct i.notice_id)::int from dmca_items i join dmca_notices n on n.id = i.notice_id
   where n.status = 'accepted' and i.status = 'hidden' and n.decided_at > now() - make_interval(months => cfg_int('dmca_reincidencia_meses'))
     and case when p_negocio is not null then i.owner_side = 'negocio' and i.business_id = p_negocio
              else i.owner_side = 'persona' and i.user_id = any ((select sus_cuentas(cuenta_que_queda(p_user)))::uuid[]) end $$;

select tolatino_privilegios();
commit;
