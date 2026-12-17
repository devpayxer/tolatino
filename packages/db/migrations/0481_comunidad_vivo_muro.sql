-- 0481 · 17 dic · Comunidad en vivo también en el muro: votos y comentarios. El fundador vio que en /comunidad los votos y la cantidad de comentarios
-- de una tarjeta no cambiaban hasta recargar (0476 solo mandaba al muro las publicaciones nuevas; votos y comentarios iban solo al hilo). Facebook,
-- Instagram y Nextdoor ponen al día esas cifras en vivo sin mover nada. Para que el servidor reparta también al muro de la ciudad:
--   · cm   — gana la ciudad de la publicación (ci: solo si la publicación está visible y publicada; si no, null y no va a ningún muro), su cantidad
--            de comentarios visibles (n: el derivado comments_n, que com_comments_despues ya puso: los disparadores AFTER del mismo evento corren por
--            nombre, «despues» antes que «vivo») y quién la publicó (pa: solo para que el servidor no la reparta a quien tiene un bloqueo con esa
--            persona; nunca sale al navegador).
--   · voto — el de la publicación gana su ciudad (ci); el de un comentario no (no va al muro).
-- NUNCA el texto ni datos de la persona (guardián comunidadEnVivo): solo ids y cifras que ya ve cualquiera que ve la tarjeta.
--
-- compatible: solo create or replace de dos funciones de 0476 con los mismos disparadores; los avisos ganan campos que la app anterior ignora (lee solo los suyos).
-- Vuelta atrás: volver a correr las definiciones de com_comments_vivo y com_votos_vivo de 0476 (sin ci, n ni pa).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- Comentario nuevo (n), editado o vuelto a mostrar (e), borrado u ocultado (b); con la ciudad y la cuenta de la publicación para su tarjeta del muro.
create or replace function com_comments_vivo() returns trigger language plpgsql as $$
declare e text; ci text; n int; pa text;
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
  select case when p.status = 'visible' and p.publish_at <= now() then p.city_id end, p.comments_n, coalesce(p.author_user_id::text, '')
    into ci, n, pa from com_posts p where p.id = new.post_id;
  perform pg_notify('comunidad', json_build_object('k', 'cm', 'p', new.post_id, 'c', new.id, 'r', new.parent_id, 'e', e, 'a', new.author_user_id,
    'ci', ci, 'n', n, 'pa', coalesce(pa, ''))::text);
  return null;
end $$;

-- Votos: los de la publicación llevan su ciudad (van también a su muro); los de un comentario, no.
create or replace function com_votos_vivo() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'com_posts' then
    perform pg_notify('comunidad', json_build_object('k', 'voto', 'ci', new.city_id, 'p', new.id, 'c', null, 'u', new.up_n, 'd', new.down_n, 's', new.score, 'a', coalesce(new.author_user_id::text, ''))::text);
  else
    perform pg_notify('comunidad', json_build_object('k', 'voto', 'ci', null, 'p', new.post_id, 'c', new.id, 'u', new.up_n, 'd', new.down_n, 's', new.score, 'a', new.author_user_id)::text);
  end if;
  return null;
end $$;

select tolatino_privilegios();

commit;
