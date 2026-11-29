-- 0244 · La fusión de cuentas sigue a la persona (29 nov, LAUNCH 9b «Lo que se queda en la fusionada es contenido público vivo en una cuenta que ya
-- no entra», «Fusión de cuentas: lo que dejó la segunda revisión de Fable» y «Lo que otras personas tienen con la cuenta fusionada sigue apuntando a
-- ella»). D = la cuenta que se fue (status 'merged', merged_into = H); H = la que quedó. Aquí, lo de la base:
--   (1) users_fusionadas_idx: las cuentas fusionadas en otra, por users.merged_into; parcial (solo las fusionadas: casi ninguna fila de users). Lo
--       leen la exportación («Descargar mis datos» y «Exportar sus datos»: lib/datos/exportar.ts), la purga a los 30 días (lib/datos/purgar.ts), el
--       historial de sanciones (Colas, Usuarios 360°, Apelaciones) y «útil» de una reseña. Sin él, cada una recorría users entera.
--   (2) fusionadas_en(uid): las cuentas fusionadas en uid, en cadena (si la que se fue tenía a su vez otras fusionadas en ella), con su nivel; cada
--       nivel por el índice (1). Tope de 20 niveles: no hay ciclos (fusionar rechaza una cuenta ya fusionada en los dos lados), el tope es por si acaso.
--       sus_cuentas(uid): uid y sus fusionadas, como texto (sanctions.target_id es texto): «target_id = any (sus_cuentas($1))» va por el índice de
--       sanctions (target_kind, target_id).
--   (3) follows_comunidad: dentro de la fusión de D en H (fusion_en_curso), el seguimiento de OTRA persona que pasa de seguir a D a seguir a H
--       (lib/datos/fusionar.ts) no suma por fila: fusionar recalcula al final las cifras de las dos (com_perfil_recalcular); quien sigue sigue a una
--       cuenta, su following_n no cambia. Lo demás, igual que la 0240 (y su primera línea, la de la fusión de quien sigue, igual).
--   (4) com_votes_antes: dentro de la fusión de D en H, el voto de D a una publicación o un comentario de H deja de contar (counted = false: un
--       estado; el voto queda y com_votes_despues resta su cifra). Es lo único que cambia counted después de votar: fuera de esa fusión, como antes
--       («cambiar de signo no cambia si cuenta»), y nunca vuelve a contar por aquí.
--       com_votos_fusion(de, a): lo que hace la fusión con esos votos (la app no escribe com_votes salvo con com_votar: guardián votoUnico), con los
--       puntos que dieron revertidos; solo dentro de esa fusión.
--   (5) reviews_utiles(rid): las marcas «útil» de una reseña sin las de las cuentas fusionadas en su autora (es la misma persona: «No puedes marcar
--       tu propia reseña»). Lo usan marcarUtil (lib/resenas.ts) al contar y la fusión al recalcular las reseñas de H que D marcó.
-- Lo que esperan las lecturas y las escrituras: el índice toma SHARE sobre users (deja leer, las escrituras esperan) mientras se construye y hasta el
-- commit; lee la tabla entera para construirse. users es chica donde corre esta migración (el sandbox, ~7 000 cuentas: milisegundos; producción,
-- vacía hasta la fase 9). Con users grande, la vía concurrently de 9o (LAUNCH «Índices sobre tablas grandes en producción»). Las funciones, un
-- instante cada una. Con el tope de migracionConTope: si users está ocupada al pedir su candado, falla en 5 s sin aplicar nada y migrar.sh reintenta.
-- compatible: un índice nuevo (no único, sin condición que valide algo) y funciones nuevas que la app anterior no llama; follows_comunidad y
-- com_votes_antes con la misma firma: la app anterior no cambia a quién se sigue ni counted (su fusión no mueve seguidores ni toca los votos), así que
-- con ella dan exactamente lo mismo que con la 0240. Su marcarUtil cuenta todas las marcas, como antes: una reseña de H que D marcó vuelve a contar
-- la de D si alguien la marca con la app anterior, hasta la siguiente marca con la app nueva (solo durante el despliegue).
-- Y la purga: si la app anterior purga una cuenta durante el despliegue, pone purged_at sin purgar sus fusionadas, y la app nueva ya no vuelve a
-- leer esa cuenta: lo de sus fusionadas queda sin purgar (solo en esa ventana; LAUNCH «Fusión 0244: lo que dejó la tercera revisión de Fable»).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) Las fusionadas en una cuenta.
create index if not exists users_fusionadas_idx on users (merged_into) where merged_into is not null;

-- (2) En cadena, por el índice; cada cuenta una vez, con el nivel más corto.
create or replace function fusionadas_en(uid uuid) returns table (id uuid, nivel integer) language sql stable as $$
  with recursive f (id, nivel) as (
    select u.id, 1 from users u where u.merged_into = uid
    union all
    select u.id, f.nivel + 1 from f join users u on u.merged_into = f.id where f.nivel < 20
  )
  select f.id, min(f.nivel)::integer from f group by f.id
$$;
create or replace function sus_cuentas(uid uuid) returns text[] language sql stable as $$
  select array(select uid::text union all select f.id::text from fusionadas_en(uid) f)
$$;

-- (3) Las cifras de quien sigue y de a quién sigue (0240), sin sumar por fila dentro de la fusión: ni cuando cambia quien sigue (la que se va → la
-- que queda) ni cuando cambia a quién se sigue (la que se va → la que queda). La segunda, en un «if» aparte: target_id es texto y solo es una cuenta
-- (uuid) cuando target_kind es 'user'.
create or replace function follows_comunidad() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and fusion_en_curso(old.follower_user_id, new.follower_user_id) then return null; end if;
  if tg_op = 'UPDATE' and old.follower_user_id = new.follower_user_id and old.target_kind = 'user' and new.target_kind = 'user' then
    if fusion_en_curso(old.target_id::uuid, new.target_id::uuid) then return null; end if;
  end if;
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

-- (4) El voto (0240), y dentro de la fusión de quien votó en la autora de lo votado, deja de contar.
create or replace function com_votes_antes() returns trigger language plpgsql as $$
declare autor uuid; existe boolean;
begin
  if tg_op = 'UPDATE' then
    if (new.target_kind, new.target_id, new.user_id) is distinct from (old.target_kind, old.target_id, old.user_id) or new.device is distinct from old.device then
      raise exception 'un voto no cambia de destino, persona ni dispositivo';
    end if;
    -- 0244 · La fusión de la cuenta que votó (old.user_id) en la autora de lo votado: el voto queda y deja de contar (es la misma persona).
    if old.counted and not new.counted then
      if old.target_kind = 'post' then
        select p.author_user_id into autor from com_posts p where p.id = old.target_id;
      else
        select c.author_user_id into autor from com_comments c where c.id = old.target_id;
      end if;
      if fusion_en_curso(old.user_id, autor) then
        new.updated_at := now();
        return new;
      end if;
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

-- (4b) Lo que hace la fusión con esos votos, aquí (la app no escribe com_votes salvo con com_votar: guardián votoUnico): los votos de la cuenta que
-- se va a publicaciones y comentarios de la que queda dejan de contar y los puntos que dieron a la que queda se revierten (pts_revertir: el asiento
-- inverso, como al quitar el voto). Solo dentro de la fusión de esa cuenta a esa otra (si no, lanza: fuera de ella com_votes_antes no lo deja y
-- quedaría a medias). Por com_votes_persona_idx (user_id). Devuelve cuántos votos y cuántos puntos (0 o negativo).
create or replace function com_votos_fusion(de uuid, a uuid) returns table (n integer, p integer) language plpgsql as $$
begin
  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion: solo dentro de la fusión de esa cuenta a esa otra'; end if;
  return query
    with x as (
      update com_votes v set counted = false
       where v.user_id = de and v.counted
         and case v.target_kind when 'post' then exists (select 1 from com_posts cp where cp.id = v.target_id and cp.author_user_id = a)
                                else exists (select 1 from com_comments ck where ck.id = v.target_id and ck.author_user_id = a) end
      returning v.target_kind, v.target_id, v.v)
    select count(*)::integer, coalesce(sum(case when x.v = 1 then pts_revertir(a, 'com_vote', x.target_kind || ':' || x.target_id || ':' || de::text, 'voto') else 0 end), 0)::integer from x;
end $$;

-- (5) «Útil» de una reseña, sin las marcas de las cuentas fusionadas en su autora. Las fusionadas se leen una vez por reseña (no por marca).
create or replace function reviews_utiles(rid bigint) returns integer language sql stable as $$
  select count(*)::integer from review_helpful h
   where h.review_id = rid
     and not (h.user_id = any (array(select f.id from reviews r cross join lateral fusionadas_en(r.user_id) f where r.id = rid)))
$$;

commit;
