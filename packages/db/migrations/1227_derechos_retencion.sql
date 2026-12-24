-- 1227 · 24 dic (carril Confianza, pieza 2) · La marca de retención de lo ocultado por un aviso de derechos de autor (dmca_items.held). Mientras está puesta, la BASE
-- no deja que se vuelva a mostrar por ningún camino (apelar, decidir una apelación, «Restaurar» de la 360, una revisión automática) ni que se borre o se purgue
-- mientras el caso viva. Solo la quita el cierre del aviso (una persona, con su motivo) o la contranotificación con su plazo cumplido.
-- compatible: los disparadores solo miran filas con la marca (no hay ninguna hasta que la app nueva acepte un aviso); la app anterior sigue igual.
-- Vuelta atrás: drop trigger derechos_retencion en las ocho tablas, derechos_no_apela en appeals y dmca_items_antes en dmca_items; drop de las funciones derechos_*
--   de este archivo y dmca_items_antes().
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- Los comentarios de una novedad no guardaban por qué se ocultaron: hace falta para distinguir un aviso de otra causa.
alter table post_comments add column if not exists hidden_reason text check (char_length(hidden_reason) <= 500);

-- El número del aviso que retiene algo (null = nada lo retiene).
create or replace function derechos_retenido(p_kind text, p_id text) returns text language sql stable set search_path = public, pg_temp as $$
  select n.number from dmca_items i join dmca_notices n on n.id = i.notice_id where i.held and i.kind = p_kind and i.target_id = p_id order by i.id limit 1 $$;
-- …y si además el caso sigue vivo (no se purga).
create or replace function derechos_caso_vivo(p_kind text, p_id text) returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from dmca_items i join dmca_notices n on n.id = i.notice_id where i.held and i.kind = p_kind and i.target_id = p_id and n.closed_at is null) $$;
-- ¿Algo de esta cuenta está retenido en un caso vivo? Su purga espera a que el caso se cierre (dmca_contestar_dias o lo que dure la contranotificación).
create or replace function derechos_retiene_cuenta(p_user uuid) returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from dmca_items i join dmca_notices n on n.id = i.notice_id where i.held and n.closed_at is null and i.user_id = any ((select sus_cuentas(cuenta_que_queda(p_user)))::uuid[])) $$;

-- Oculto por un aviso o por otra causa: lo dice el motivo que guarda cada tabla. Al soltar, vuelve solo lo que oculta un aviso y nada más.
create or replace function derechos_donde(p_kind text, out tabla text, out motivo text, out oculto text) language sql immutable set search_path = public, pg_temp as $$
  select v.t, v.m, v.o from (values
    ('com_post', 'com_posts', 'hidden_reason', 'status = ''hidden'''), ('com_comment', 'com_comments', 'hidden_reason', 'status = ''hidden'''),
    ('post_comment', 'post_comments', 'hidden_reason', 'status = ''hidden'''), ('review', 'reviews', 'hidden_reason', 'status = ''hidden'''),
    ('media', 'media', 'removed_note', 'status = ''removed'' and removed_reason = ''admin'' and purged_at is null'), ('post', 'business_posts', 'hidden_reason', 'hidden_at is not null'),
    ('job', 'job_postings', 'hidden_reason', 'hidden_at is not null'), ('event', 'events', 'hidden_reason', 'hidden_at is not null'),
    ('item', 'items', 'hidden_reason', 'status = ''hidden'' and removed_at is null')) as v (k, t, m, o) where v.k = p_kind $$;
-- 'aviso' · 'otra' · null (no está oculto).
create or replace function derechos_oculto_por(p_kind text, p_id text) returns text language plpgsql stable set search_path = public, pg_temp as $$
declare d record; r text;
begin
  select * into d from derechos_donde(p_kind);
  if d.tabla is null then return null; end if;
  execute format('select case when %I ~ %L then ''aviso'' else ''otra'' end from %I where id = %L and %s', d.motivo, '^Aviso de derechos de autor DA-[0-9]+$', d.tabla, p_id, d.oculto) into r;
  return r;
end $$;
-- Anota la otra causa de algo que ya ocultaba solo un aviso.
create or replace function derechos_otra_causa(p_kind text, p_id text, p_motivo text) returns boolean language plpgsql set search_path = public, pg_temp as $$
declare d record;
begin
  if derechos_retenido(p_kind, p_id) is null or derechos_oculto_por(p_kind, p_id) is distinct from 'aviso' then return false; end if;
  select * into d from derechos_donde(p_kind);
  execute format('update %I set %I = $1 where id = %L', d.tabla, d.motivo, p_id) using p_motivo;
  return true;
end $$;
-- La otra causa se resolvió a favor mientras un aviso lo retiene: queda oculto solo por el aviso. Una foto en revisión sin decidir, también.
create or replace function derechos_queda_por_aviso(p_kind text, p_id text) returns void language plpgsql set search_path = public, pg_temp as $$
declare d record; num text := derechos_retenido(p_kind, p_id);
begin
  if num is null then return; end if;
  if derechos_oculto_por(p_kind, p_id) = 'otra' then
    select * into d from derechos_donde(p_kind);
    execute format('update %I set %I = $1 where id = %L', d.tabla, d.motivo, p_id) using 'Aviso de derechos de autor ' || num;
  elsif p_kind = 'media' then
    update media set status = 'removed', removed_reason = 'admin', removed_note = 'Aviso de derechos de autor ' || num, removed_at = now() where id = uuid_o_nulo(p_id) and status = 'review' and rev_llave is null;
  end if;
end $$;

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
  if old.status = 'restored' and (to_jsonb(new) - 'business_id') is distinct from (to_jsonb(old) - 'business_id') then raise exception 'lo que ya se volvió a mostrar no cambia'; end if;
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

-- Reincidencia: cuántas COSAS distintas tiene ocultas por avisos ACEPTADOS y no revertidos una persona (con sus cuentas juntadas) o un negocio en
-- dmca_reincidencia_meses. Varios avisos sobre lo mismo cuentan uno; lo que tiene una respuesta pendiente (recibida o pasada) no cuenta.
create or replace function derechos_reincidencia(p_user uuid, p_negocio text) returns int language sql stable set search_path = public, pg_temp as $$
  select count(distinct (i.kind, i.target_id))::int from dmca_items i join dmca_notices n on n.id = i.notice_id
   where n.status = 'accepted' and i.status = 'hidden' and not exists (select 1 from dmca_counters k where k.id = i.counter_id and k.status in ('received', 'sent')) and n.decided_at > now() - make_interval(months => cfg_int('dmca_reincidencia_meses'))
     and case when p_negocio is not null then i.owner_side = 'negocio' and i.business_id = p_negocio
              else i.owner_side = 'persona' and i.user_id = any ((select sus_cuentas(cuenta_que_queda(p_user)))::uuid[]) end $$;

select tolatino_privilegios();
commit;
