-- 0240 · La fusión de cuentas no deja filas que la app no permite y las cifras de la Comunidad siguen a lo que mueve (29 nov, LAUNCH 9b «La fusión de
-- dos cuentas que se relacionaban entre sí deja filas que la app no permite»). lib/datos/fusionar.ts mueve cada fila «mover» del mapa con
-- «update … set <columna> = <la cuenta que queda>». Lo que apuntaba a la otra cuenta (seguirla, la mejor respuesta de su publicación, lo que votó…)
-- ahora se queda en la fusionada (CON_LA_OTRA, en el código). Aquí, lo de la base:
--   (1) follows_antes («nadie se sigue a sí mismo», «hay un bloqueo entre las dos personas») corría solo al insertar: ahora también cuando la fila
--       cambia de persona o de a quién sigue (la fusión es la única que lo hace). Un seguimiento a sí misma no puede quedar, ni por la fusión.
--   (2) follows_comunidad (following_n y followers_n de community_profiles) corría al insertar y al borrar: la fila movida dejaba la cifra en la cuenta
--       fusionada y la que queda no la sumaba. Ahora también al cambiar de persona: resta en la de antes, suma en la de ahora.
--   (3) com_posts y com_comments al cambiar el autor (solo la fusión: com_comments_forma, 0237): posts_n (la publicación visible) y answers_best_n
--       (el comentario que es la mejor respuesta de su publicación) pasan con la fila (com_autor_cifras). Y lo que la base exige al elegir la mejor
--       respuesta (com_posts_mejor: «la mejor respuesta es de otra persona») y al votar (com_votes_antes: «lo propio no se vota») vale también con el
--       autor nuevo (com_autor_antes).
--   (4) account_merges.stayed: lo que se quedó en la fusionada por apuntar a la otra cuenta, por tabla (Usuarios 360° › Privacidad lo dice).
-- compatible: follows_antes y follows_comunidad con la misma firma y, al insertar y al borrar (lo único que hace la app anterior con follows), el mismo
-- resultado y el mismo mensaje que antes; com_autor_antes y com_autor_cifras son nuevas y corren solo al cambiar el autor, que la app anterior hace solo
-- en su fusión (y ahí, sin esto, dejaba las cifras atrás); account_merges.stayed lleva su valor por omisión ('{}'), así que el insert de la app anterior
-- (sin la columna) sigue entrando.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) La misma regla al seguir y al cambiar la persona o a quién se sigue.
create or replace function follows_antes() returns trigger language plpgsql as $$
begin
  if new.target_kind = 'user' then
    if new.target_id = new.follower_user_id::text then raise exception 'nadie se sigue a sí mismo'; end if;
    if com_bloqueados(new.follower_user_id, new.target_id::uuid) then raise exception 'hay un bloqueo entre las dos personas'; end if;
  end if;
  return new;
end $$;
drop trigger if exists follows_antes on follows;
create trigger follows_antes before insert or update of follower_user_id, target_kind, target_id on follows for each row execute function follows_antes();

-- (2) Los contadores de quien sigue y de a quién sigue, también cuando la fila cambia (la fusión): lo de antes se resta, lo de ahora se suma.
create or replace function follows_comunidad() returns trigger language plpgsql as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' then
    perform com_perfil_suma(old.follower_user_id, 'following_n', -1);
    perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.target_kind = 'user' then
    perform com_perfil_suma(new.follower_user_id, 'following_n', 1);
    perform com_perfil_suma(new.target_id::uuid, 'followers_n', 1);
  end if;
  return null;
end $$;
drop trigger if exists follows_comunidad on follows;
create trigger follows_comunidad after insert or update of follower_user_id, target_kind, target_id or delete on follows for each row execute function follows_comunidad();

-- (3) El autor de una publicación o de un comentario cambia solo en la fusión de cuentas (com_comments_forma y lib/datos/fusionar.ts).
-- Antes: lo que la base exige al elegir la mejor respuesta y al votar vale también con el autor nuevo (la fusión deja esas filas en la fusionada).
create or replace function com_autor_antes() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'com_posts' then
    if exists (select 1 from com_comments k where k.id = new.best_comment_id and k.author_user_id = new.author_user_id) then raise exception 'la mejor respuesta es de otra persona'; end if;
    if exists (select 1 from com_votes v where v.target_kind = 'post' and v.target_id = new.id and v.user_id = new.author_user_id) then raise exception 'lo propio no se vota'; end if;
  else
    if exists (select 1 from com_posts p where p.id = new.post_id and p.best_comment_id = new.id and p.author_user_id = new.author_user_id) then raise exception 'la mejor respuesta es de otra persona'; end if;
    if exists (select 1 from com_votes v where v.target_kind = 'comment' and v.target_id = new.id and v.user_id = new.author_user_id) then raise exception 'lo propio no se vota'; end if;
  end if;
  return new;
end $$;
drop trigger if exists com_posts_autor_antes on com_posts;
create trigger com_posts_autor_antes before update of author_user_id on com_posts for each row when (old.author_user_id is distinct from new.author_user_id) execute function com_autor_antes();
drop trigger if exists com_comments_autor_antes on com_comments;
create trigger com_comments_autor_antes before update of author_user_id on com_comments for each row when (old.author_user_id is distinct from new.author_user_id) execute function com_autor_antes();

-- Después: las cifras de la Comunidad pasan con la fila. posts_n cuenta las publicaciones visibles (com_posts_despues): se mueve si lo era ANTES del
-- cambio (si el mismo update cambia el estado, com_posts_despues lo aplica a la cuenta nueva). answers_best_n cuenta los comentarios que son la mejor
-- respuesta de su publicación (com_posts_despues, al elegirla).
create or replace function com_autor_cifras() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'com_posts' then
    if old.status = 'visible' then
      perform com_perfil_suma(old.author_user_id, 'posts_n', -1);
      perform com_perfil_suma(new.author_user_id, 'posts_n', 1);
    end if;
  elsif exists (select 1 from com_posts p where p.id = new.post_id and p.best_comment_id = new.id) then
    perform com_perfil_suma(old.author_user_id, 'answers_best_n', -1);
    perform com_perfil_suma(new.author_user_id, 'answers_best_n', 1);
  end if;
  return null;
end $$;
drop trigger if exists com_posts_autor_cifras on com_posts;
create trigger com_posts_autor_cifras after update of author_user_id on com_posts for each row when (old.author_user_id is distinct from new.author_user_id) execute function com_autor_cifras();
drop trigger if exists com_comments_autor_cifras on com_comments;
create trigger com_comments_autor_cifras after update of author_user_id on com_comments for each row when (old.author_user_id is distinct from new.author_user_id) execute function com_autor_cifras();

-- (4) Lo que se quedó en la fusionada por apuntar a la otra cuenta (tabla.columna → filas), junto a lo movido (tables).
alter table account_merges add column if not exists stayed jsonb not null default '{}'::jsonb;

commit;
