-- 0246 · Fusión 0244: lo que dejó la tercera revisión de Fable (29 nov, LAUNCH 9b «Fusión 0244: lo que dejó la tercera revisión de Fable»). D = la
-- cuenta que se fue (status 'merged', merged_into = H); H = la que quedó. Aquí, lo de la base:
--   (1) content_reports.by_system: el reporte que abre To'Latino solo (hoy, el «coi» de la reseña de D a un negocio de H que se quedó en la
--       fusionada; lib/datos/fusionar.ts). reporter_user_id sigue siendo quien aplicó la fusión (no puede ser nula y deja rastro de quién la
--       aplicó), pero el reporte no es suyo: no cuenta en su cupo de reportes del día (lib/reportar-contenido.ts, lib/moderacion.ts limiteDia,
--       lib/resenas.ts reportarResena), no sale en su archivo («Descargar mis datos»: lib/datos/exportar.ts) y la cola dice «To'Latino
--       (automático)» en vez de su nombre (lib/admin-colas.ts, app/admin/Colas.tsx).
--   (2) media_deletions: las fotos que la purga a los 30 días saca del almacén DESPUÉS de su commit (lib/datos/purgar.ts). Antes salían ANTES de la
--       transacción: si la persona restauraba su cuenta entre la comprobación previa y el candado, perdía sus fotos (y las de sus fusionadas) sin
--       purga. Ahora la purga anota cada foto en su transacción (la url de la fila antes de vaciarla, su ancho y sus variantes, la copia de la
--       revisión), ligada a su corrida (purge_runs); si la transacción se deshace, no queda nada anotado ni nada borrado. Después del commit sale del
--       almacén y queda hecha (done_at); la que falla queda con su error y su próximo intento, y el barrido de la purga la reintenta. Nada se borra:
--       done_at es el estado. Sin datos de la persona: la llave es un uuid del almacén y la cuenta está en su corrida.
--   (3) com_votes_antes: dentro de la fusión de D en H, un voto deja de contar (counted = false) también en sentido inverso: el de H a lo de D que
--       se quedó en la fusionada (la publicación o el comentario de D que H votó no se mueve: «lo propio no se vota»). Fuera de esa fusión, como
--       siempre (cambiar el voto no cambia si cuenta). com_votos_fusion_vuelta(de, a): lo que hace la fusión con esos votos, con los puntos que
--       dieron a D revertidos (pts_revertir: solo revierte el último asiento positivo de cada cadena, así que repetirla no resta dos veces); solo
--       dentro de esa fusión. com_votos_fusion (0244, de D a lo de H) no cambia.
--   (4) cuenta_que_queda(uid): la cuenta en la que terminó uid siguiendo merged_into (en cadena, con tope; uid misma si no se fusionó). Por la llave
--       de users, un nivel por fusión.
--       reviews_utiles(rid): el «útil» de una reseña sin las marcas de la misma persona: la cuenta que quedó de su autora y todas las fusionadas en
--       ella (antes, solo las fusionadas en la autora: el «útil» de H a una reseña de D que se quedó seguía contando). Lo usan marcarUtil
--       (lib/resenas.ts) y la fusión, que ahora recalcula también las reseñas de D que H marcó.
-- Lo que esperan las lecturas y las escrituras: el «add column» con valor por omisión constante no reescribe content_reports (solo su catálogo; un
-- instante con su candado); media_deletions es nueva (nadie la lee aún); las funciones, un instante cada una. Con el tope de migracionConTope: si una
-- tabla está ocupada al pedir su candado, falla en 5 s sin aplicar nada y migrar.sh reintenta.
-- compatible: la columna nueva tiene valor por omisión (false) y la app anterior no la escribe ni la lee: sus reportes son de personas (false) y su
-- fusión abre el «coi» como antes (sale a nombre de quien aprobó, como hoy); media_deletions y com_votos_fusion_vuelta y cuenta_que_queda son nuevas y
-- la app anterior no las llama. com_votes_antes con la misma firma: la app anterior nunca pone counted = false (com_votos_fusion es de la base y no
-- cambia), así que el sentido inverso no la alcanza. reviews_utiles con la misma firma cuenta MENOS marcas solo para reseñas de una cuenta fusionada
-- o con fusionadas (las de la misma persona): con la app anterior, su marcarUtil ya la llama y obtiene la cifra correcta; nada falla.
-- Y el «coi» que la app anterior abre durante el despliegue queda con by_system = false para siempre (una fila por fusión con conflicto de interés en esa
-- ventana): sale a nombre de quien aprobó y cuenta en su cupo, como antes de esta migración (revisión de Fable de bcde3fe).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) El reporte que abre To'Latino solo.
alter table content_reports add column if not exists by_system boolean not null default false;

-- (2) Las fotos que la purga saca del almacén después de su commit.
create table if not exists media_deletions (
  id          bigint generated always as identity primary key,
  run_id      bigint not null references purge_runs (id),       -- la corrida de la purga que la anotó (su cuenta, la vencida o una fusionada)
  media_id    uuid references media (id),                       -- la fila de la foto (ya vaciada: url 'borrada' o 'privado/borrada')
  url         text not null,                                    -- la url de la fila ANTES de vaciarla: de ella sale la llave del almacén
  w           integer,                                          -- el ancho de la maestra (la variante de ese ancho); nulo: se lee de la maestra
  var_widths  smallint[],                                       -- las variantes que el barrido guardó
  rev_llave   text,                                             -- la copia de la revisión automática (privado/rev/<uuid>.jpg)
  attempts    smallint not null default 0 check (attempts >= 0),
  last_error  text check (char_length(last_error) <= 300),
  next_at     timestamptz not null default now() + interval '5 minutes', -- el barrido la reintenta desde aquí (la purga la intenta al terminar)
  done_at     timestamptz,                                      -- salió del almacén (o no tenía llave)
  created_at  timestamptz not null default now()
);
create index if not exists media_deletions_pendientes_idx on media_deletions (next_at, id) where done_at is null;
create index if not exists media_deletions_corrida_idx on media_deletions (run_id);

-- (3) El voto (0244), y dentro de la fusión de una cuenta en la otra deja de contar en los dos sentidos: el de la que se va a lo de la que queda
-- (fusion_en_curso(quien votó, autora)) y el de la que queda a lo de la que se va que se quedó en la fusionada (fusion_en_curso(autora, quien votó)).
create or replace function com_votes_antes() returns trigger language plpgsql as $$
declare autor uuid; existe boolean;
begin
  if tg_op = 'UPDATE' then
    if (new.target_kind, new.target_id, new.user_id) is distinct from (old.target_kind, old.target_id, old.user_id) or new.device is distinct from old.device then
      raise exception 'un voto no cambia de destino, persona ni dispositivo';
    end if;
    -- 0244 · La fusión de la cuenta que votó (old.user_id) en la autora de lo votado: el voto queda y deja de contar (es la misma persona).
    -- 0246 · Y la de la autora de lo votado en la cuenta que votó (el voto de la que queda a lo de la que se va que se quedó en la fusionada).
    if old.counted and not new.counted then
      if old.target_kind = 'post' then
        select p.author_user_id into autor from com_posts p where p.id = old.target_id;
      else
        select c.author_user_id into autor from com_comments c where c.id = old.target_id;
      end if;
      if fusion_en_curso(old.user_id, autor) or fusion_en_curso(autor, old.user_id) then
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

-- (3b) Lo que hace la fusión con los votos de la que queda (a) a publicaciones y comentarios de la que se va (de) que se quedaron en la fusionada: dejan
-- de contar y los puntos que dieron a la que se va se revierten (pts_revertir, la referencia de puntosDelVoto: '<tipo>:<id>:<quien votó>'). Solo
-- dentro de la fusión de esa cuenta a esa otra (si no, lanza). Por com_votes_persona_idx (user_id = a). Devuelve cuántos votos y cuántos puntos.
create or replace function com_votos_fusion_vuelta(de uuid, a uuid) returns table (n integer, p integer) language plpgsql as $$
begin
  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion_vuelta: solo dentro de la fusión de esa cuenta a esa otra'; end if;
  return query
    with x as (
      update com_votes v set counted = false
       where v.user_id = a and v.counted
         and case v.target_kind when 'post' then exists (select 1 from com_posts cp where cp.id = v.target_id and cp.author_user_id = de)
                                else exists (select 1 from com_comments ck where ck.id = v.target_id and ck.author_user_id = de) end
      returning v.target_kind, v.target_id, v.v)
    select count(*)::integer, coalesce(sum(case when x.v = 1 then pts_revertir(de, 'com_vote', x.target_kind || ':' || x.target_id || ':' || a::text, 'voto') else 0 end), 0)::integer from x;
end $$;

-- (4) La cuenta en la que terminó una cuenta (en cadena; ella misma si no se fusionó). Un paso por fusión, cada uno por la llave de users (un bucle, no
-- una consulta recursiva: con «merged_into is not null» el plan podía recorrer el índice de TODAS las fusionadas en cada paso). Tope de 20 niveles
-- (fusionar no deja ciclos).
create or replace function cuenta_que_queda(uid uuid) returns uuid language plpgsql stable as $$
declare x uuid := uid; s uuid; n integer := 0;
begin
  loop
    select u.merged_into into s from users u where u.id = x;
    exit when s is null or n >= 20;
    x := s; n := n + 1;
  end loop;
  return x;
end $$;

-- «Útil» de una reseña sin las marcas de la misma persona: la cuenta que quedó de la autora y sus fusionadas (en cadena), leídas una vez por reseña.
create or replace function reviews_utiles(rid bigint) returns integer language sql stable as $$
  select count(*)::integer from review_helpful h
   where h.review_id = rid
     and not (h.user_id = any (array(select p.id from reviews r cross join lateral (select cuenta_que_queda(r.user_id) as raiz) q
                                       cross join lateral (select q.raiz as id union all select f.id from fusionadas_en(q.raiz) f) p where r.id = rid)))
$$;

commit;
