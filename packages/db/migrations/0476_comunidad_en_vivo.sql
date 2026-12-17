-- 0476 · Comunidad en vivo (mandato «Comunidad» del fundador, 16 dic). Comparado con Facebook, Nextdoor e Instagram: el muro avisa «N publicaciones
-- nuevas · Ver» sin saltar solo (Facebook, Nextdoor) y el hilo de una publicación se pone al día sin recargar (comentarios, ediciones, borrados y
-- votos, como Instagram y Facebook). El mismo mecanismo que Mensajes en vivo (0143, guardián mensajesEnVivo): la base avisa por NOTIFY con lo
-- MÍNIMO y UNA conexión por proceso escucha (apps/web/lib/comunidad-vivo.ts) y reparte a los SSE abiertos (/api/comunidad/vivo).
--
-- Canal 'comunidad', un aviso por fila (sin N+1; la carga es de ids y cifras):
--   · pub  — publicación nueva visible: ciudad, id, tipo y autor (el autor solo lo usa el servidor para no repartirlo a quien tiene un bloqueo
--            o silencio con esa persona; nunca sale al navegador).
--   · cm   — comentario nuevo, editado o quitado (borrado u oculto): publicación, comentario, raíz y qué pasó (n / e / b), y su autor (igual).
--   · voto — cambiaron los votos de una publicación o de un comentario: up_n, down_n y score, las cifras que ya ve cualquiera que ve el hilo.
-- NUNCA el texto ni datos de la persona (guardián comunidadEnVivo): la pantalla trae lo nuevo por su camino de siempre, que vuelve a revisar el acceso.
-- Las publicaciones programadas (publish_at en el futuro) no avisan al guardarse; salen en el muro al volver a pedirlo.
--
-- compatible: solo funciones y disparadores nuevos (AFTER, devuelven null); ningún dato ni columna cambia.
-- Vuelta atrás: drop trigger com_posts_vivo, com_posts_votos_vivo, com_comments_vivo, com_comments_votos_vivo y sus funciones.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- Publicación nueva (solo la que ya se ve: visible y publicada).
create or replace function com_posts_vivo() returns trigger language plpgsql as $$
begin
  if new.status = 'visible' and new.publish_at <= now() then
    perform pg_notify('comunidad', json_build_object('k', 'pub', 'ci', new.city_id, 'p', new.id, 't', new.kind, 'a', coalesce(new.author_user_id::text, ''))::text);
  end if;
  return null;
end $$;
drop trigger if exists com_posts_vivo on com_posts;
create trigger com_posts_vivo after insert on com_posts for each row execute function com_posts_vivo();

-- Comentario nuevo (n), editado o vuelto a mostrar (e), borrado u ocultado (b).
create or replace function com_comments_vivo() returns trigger language plpgsql as $$
declare e text;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'visible' then return null; end if;
    e := 'n';
  elsif new.status is distinct from old.status then
    e := case when new.status = 'visible' then 'e' else 'b' end;
  elsif new.status = 'visible' and new.body is distinct from old.body then
    e := 'e';
  else
    return null;
  end if;
  perform pg_notify('comunidad', json_build_object('k', 'cm', 'p', new.post_id, 'c', new.id, 'r', new.parent_id, 'e', e, 'a', new.author_user_id)::text);
  return null;
end $$;
drop trigger if exists com_comments_vivo on com_comments;
create trigger com_comments_vivo after insert or update of body, status on com_comments for each row execute function com_comments_vivo();

-- Votos (los contadores derivados que escribe com_votar por sus disparadores): solo si cambiaron y la fila se ve.
create or replace function com_votos_vivo() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'com_posts' then
    perform pg_notify('comunidad', json_build_object('k', 'voto', 'p', new.id, 'c', null, 'u', new.up_n, 'd', new.down_n, 's', new.score, 'a', coalesce(new.author_user_id::text, ''))::text);
  else
    perform pg_notify('comunidad', json_build_object('k', 'voto', 'p', new.post_id, 'c', new.id, 'u', new.up_n, 'd', new.down_n, 's', new.score, 'a', new.author_user_id)::text);
  end if;
  return null;
end $$;
drop trigger if exists com_posts_votos_vivo on com_posts;
create trigger com_posts_votos_vivo after update of up_n, down_n on com_posts for each row
  when (new.status = 'visible' and (old.up_n, old.down_n) is distinct from (new.up_n, new.down_n)) execute function com_votos_vivo();
drop trigger if exists com_comments_votos_vivo on com_comments;
create trigger com_comments_votos_vivo after update of up_n, down_n on com_comments for each row
  when (new.status = 'visible' and (old.up_n, old.down_n) is distinct from (new.up_n, new.down_n)) execute function com_votos_vivo();

select tolatino_privilegios();

commit;
