-- 0240 · La fusión de cuentas no deja filas que la app no permite y las cifras de la Comunidad siguen a lo que mueve (29 nov, LAUNCH 9b «La fusión de
-- dos cuentas que se relacionaban entre sí deja filas que la app no permite»). lib/datos/fusionar.ts mueve cada fila «mover» del mapa con
-- «update … set <columna> = <la cuenta que queda>». Lo que apuntaba a la otra cuenta (seguirla, la mejor respuesta de su publicación, lo que votó…)
-- ahora se queda en la fusionada (CON_LA_OTRA, en el código). Aquí, lo de la base:
--   (1) follows_antes («nadie se sigue a sí mismo», «hay un bloqueo entre las dos personas») corría solo al insertar: ahora también cuando la fila
--       cambia de persona o de a quién sigue (la fusión es la única que lo hace). Un seguimiento a sí misma no puede quedar, ni por la fusión.
--   (2) follows_comunidad (following_n y followers_n de community_profiles) corría al insertar y al borrar: la fila movida dejaba la cifra en la cuenta
--       fusionada y la que queda no la sumaba. Ahora también al cambiar la fila, salvo DENTRO de la fusión: ahí no suma por fila (con 9 000
--       seguimientos, cada fila reescribía el mismo perfil de las dos cuentas: 24,6 s, cuadrático; revisión de Fable) y fusionar recalcula al final
--       las cifras de las dos cuentas por conjuntos (com_perfil_recalcular). followers_n de a quien se sigue no se toca nunca si a quien se sigue no
--       cambió (antes: un candado sobre el perfil de cada seguido hasta el commit, y un posible interbloqueo con un «seguir» cruzado).
--   (3) com_posts y com_comments al cambiar el autor (solo la fusión: com_comments_forma, 0237): posts_n y answers_best_n los recalcula fusionar al
--       final (com_perfil_recalcular); fuera de una fusión (nada lo hace hoy), com_autor_cifras los pasa con la fila. Y lo que la base exige al
--       elegir la mejor respuesta (com_posts_mejor: «la mejor respuesta es de otra persona») y al votar (com_votes_antes: «lo propio no se vota») vale
--       también con el autor nuevo (com_autor_antes).
--   (4) com_votes_antes lee al autor de lo votado con candado (for no key update: el mismo que toma después com_votes_despues al sumar el voto, así
--       que dos votos a lo mismo siguen en fila sin interbloquearse): un voto y una fusión a la vez ya no dejan a la cuenta que queda votando lo suyo
--       (el voto espera a la fusión y ve al autor nuevo, o la fusión espera al voto y com_autor_antes lo ve).
--   (5) account_merges.stayed: lo que se quedó en la fusionada (por apuntar a la otra cuenta o porque la otra ya lo tenía), por tabla.
-- compatible: follows_antes, follows_comunidad y com_votes_antes con la misma firma; al insertar y al borrar (lo único que la app anterior hace con
-- follows) y al votar, el mismo resultado y el mismo mensaje que antes. La fusión de la app ANTERIOR también mueve follows, com_posts y com_comments:
-- con esta base, entre dos cuentas relacionadas (una seguía a la otra o a alguien con un bloqueo con ella, una mejor respuesta cruzada, la que queda
-- votó algo de la que se va) falla ENTERA, limpia, en vez de dejar la fila que la app no permite; se reintenta con la app nueva. Entre cuentas no
-- relacionadas pasa como antes y sus cifras quedan como las dejaba la app anterior (following_n y posts_n de la fusionada, sin pasar). La función
-- com_perfil_recalcular y los disparadores com_autor_* son nuevos; account_merges.stayed lleva su valor por omisión ('{}'), así que el insert de la
-- app anterior (sin la columna) sigue entrando.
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

-- (2) Las cifras de quien sigue y de a quién sigue, también cuando la fila cambia: lo de antes se resta, lo de ahora se suma. Dentro de la fusión
-- (fusion_en_curso de esa cuenta a esa otra) no: fusionar las recalcula al final, una vez, por conjuntos. followers_n solo si cambió a quién se sigue.
create or replace function follows_comunidad() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and fusion_en_curso(old.follower_user_id, new.follower_user_id) then return null; end if;
  if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' then
    perform com_perfil_suma(old.follower_user_id, 'following_n', -1);
    if tg_op = 'DELETE' or new.target_kind <> 'user' or new.target_id <> old.target_id then perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1); end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.target_kind = 'user' then
    perform com_perfil_suma(new.follower_user_id, 'following_n', 1);
    if tg_op = 'INSERT' or old.target_kind <> 'user' or old.target_id <> new.target_id then perform com_perfil_suma(new.target_id::uuid, 'followers_n', 1); end if;
  end if;
  return null;
end $$;
drop trigger if exists follows_comunidad on follows;
create trigger follows_comunidad after insert or update of follower_user_id, target_kind, target_id or delete on follows for each row execute function follows_comunidad();

-- Las cifras de la Comunidad de UNA persona, desde sus filas y por conjuntos (lo que mantienen follows_comunidad y com_posts_despues): las recalcula
-- fusionar al terminar de mover, para las dos cuentas. Cada conteo va por un índice (follows_pkey, follows_target_idx, el del autor de com_posts y de
-- com_comments, la llave de com_posts).
create or replace function com_perfil_recalcular(uid uuid) returns void language plpgsql as $$
declare prev text;
begin
  if uid is null then return; end if;
  prev := com_derivados_entrar();
  insert into community_profiles (user_id) values (uid) on conflict (user_id) do nothing;
  -- Candado del perfil ANTES de contar (segunda revisión de Fable): si alguien sigue a uid o uid publica a la vez, su com_perfil_suma ya tiene la
  -- fila; esperamos aquí y el update de abajo cuenta con una instantánea nueva que ya ve su fila (si no, escribiría el conteo viejo y pisaría su +1).
  perform 1 from community_profiles where user_id = uid for update;
  update community_profiles set
      following_n = (select count(*)::int from follows f where f.follower_user_id = uid and f.target_kind = 'user'),
      followers_n = (select count(*)::int from follows f where f.target_kind = 'user' and f.target_id = uid::text),
      posts_n = (select count(*)::int from com_posts p where p.author_user_id = uid and p.status = 'visible'),
      answers_best_n = (select count(*)::int from com_comments k where k.author_user_id = uid and exists (select 1 from com_posts p where p.id = k.post_id and p.best_comment_id = k.id))
    where user_id = uid;
  perform com_derivados_salir(prev);
end $$;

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

-- Después, fuera de una fusión: las cifras pasan con la fila. posts_n cuenta las publicaciones visibles (com_posts_despues): se mueve si lo era ANTES
-- del cambio (si el mismo update cambia el estado, com_posts_despues lo aplica a la cuenta nueva). answers_best_n cuenta los comentarios que son la
-- mejor respuesta de su publicación (com_posts_despues, al elegirla). Dentro de la fusión no: fusionar recalcula las dos cuentas al final.
create or replace function com_autor_cifras() returns trigger language plpgsql as $$
begin
  if fusion_en_curso(old.author_user_id, new.author_user_id) then return null; end if;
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

-- (4) El voto lee al autor de lo votado con candado (el mismo que toma com_votes_despues al sumar): una fusión que cambia el autor a la vez espera,
-- o el voto la espera y ve al autor nuevo. Lo demás, igual que la 0098.
create or replace function com_votes_antes() returns trigger language plpgsql as $$
declare autor uuid; existe boolean;
begin
  if tg_op = 'UPDATE' then
    if (new.target_kind, new.target_id, new.user_id) is distinct from (old.target_kind, old.target_id, old.user_id) or new.device is distinct from old.device then
      raise exception 'un voto no cambia de destino, persona ni dispositivo';
    end if;
    new.counted := old.counted;  -- cambiar de signo no cambia si cuenta
    new.updated_at := now();
    return new;
  end if;
  if new.target_kind = 'post' then
    select p.author_user_id, true into autor, existe from com_posts p where p.id = new.target_id for no key update;
  else
    select c.author_user_id, true into autor, existe from com_comments c where c.id = new.target_id for no key update;
  end if;
  if not coalesce(existe, false) then raise exception 'lo votado no existe'; end if;
  if autor = new.user_id then raise exception 'lo propio no se vota'; end if;
  if new.device is null then
    new.counted := true;
  else
    -- Dos cuentas del mismo dispositivo votando lo mismo a la vez: una sola cuenta (candado por destino y dispositivo).
    perform pg_advisory_xact_lock(hashtextextended('com_voto:' || new.target_kind || ':' || new.target_id || ':' || new.device::text, 0));
    new.counted := not exists (select 1 from com_votes o where o.target_kind = new.target_kind and o.target_id = new.target_id and o.device = new.device and o.user_id <> new.user_id);
  end if;
  return new;
end $$;

-- (5) Lo que se quedó en la fusionada (tabla.columna → filas), junto a lo movido (tables).
alter table account_merges add column if not exists stayed jsonb not null default '{}'::jsonb;

commit;
