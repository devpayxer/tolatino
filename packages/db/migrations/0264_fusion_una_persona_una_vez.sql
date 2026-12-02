-- 0264 · Fusionar dos cuentas de la MISMA persona no deja cifras que la cuenten dos veces (30 nov, LAUNCH 9b «Lo que la fusión todavía no deja de
-- contar», (1)–(4); la DECISIÓN TOMADA de REVISION «lo que era entre ellas se queda… y sigue contando uno» pasa a hecha). D = la cuenta que se va (status
-- 'merged', merged_into = H); H = la que queda; en cadena, E se fusionó antes en D y G en H. La persona es toda la cadena: sus_cuentas(H) = H y sus
-- fusionadas (0244); dos cuentas son de la misma persona si cuenta_que_queda (0246) de las dos es la misma. Lo que la fusión deja de contar NO se borra:
-- cambia de estado (un seguimiento terminado, un voto que no cuenta) y se puede volver a mirar.
--   (1) follows.ended_at / ended_reason ('fusion'): un seguimiento terminado por la fusión. Sigue en la tabla (nada se borra) y ya no cuenta: ni en
--       following_n / followers_n (follows_comunidad y com_perfil_recalcular), ni en las listas, los conteos y los avisos de la app (todas sus consultas a
--       follows leen «ended_at is null»; guardián fusionSigueALaPersona). Termina, en toda la persona: (i) el seguimiento entre dos cuentas suyas (la que se
--       va seguía a la que queda, o al revés, o una fusionada de antes); (ii) el de un tercero que sigue a más de una cuenta de la persona (sigue a una: a la
--       que queda si la sigue; si no, a la primera que siguió); (iii) lo que la persona sigue desde más de una cuenta (una persona o un negocio: lo sigue una
--       vez, desde la que queda si lo sigue; si no, desde la primera). Antes de esta migración (DECISIÓN de REVISION) el de (i) se quedaba y contaba: borrarlo
--       era «dejar de seguir», y no contarlo desde las cifras rompía follows_comunidad cuando la purga borra la fila. Ahora follows_comunidad no resta al
--       borrar una fila que ya no contaba, y no suma ni resta lo que termina: lo hace persona_una_vez por conjuntos (la persona se recalcula entera; a cada
--       tercero, su cifra una vez). follows_fin_antes: un seguimiento nace vivo, termina SOLO si es de la misma persona o la cuenta dos veces (lo mira en la
--       fila: cuenta_que_queda de las dos puntas, o el otro seguimiento vivo de esa persona, por la llave de follows) y nunca vuelve.
--       persona_de(uid): la persona de una cuenta como uuid[] (= sus_cuentas(cuenta_que_queda(uid))), en plpgsql para que su plan quede guardado: los
--       disparadores la piden por fila y sus_cuentas, SQL, se vuelve a planear en cada llamada.
--   (2) Un voto por persona. (a) persona_una_vez: de los votos que cuentan de la persona a lo de un tercero (lo propio ya no cuenta: 0244–0254), si dos o más
--       cuentas suyas votaron lo mismo, cuenta uno: el de la que queda si votó; si no, el más viejo. Los otros quedan counted = false (el voto queda) y sus
--       puntos se revierten en la persona del autor (pts_revertir_persona, en orden de autor). (b) com_votes_antes deja que un voto deje de contar también
--       cuando otra cuenta de la misma persona (en cadena) votó lo mismo (nunca vuelve a contar por aquí), y al votar, la regla del mismo dispositivo no
--       mira a las otras cuentas de la persona (su voto ya no cuenta con este: (c)). (c) com_votar: un voto NUEVO que cuenta deja sin contar el de las otras
--       cuentas de la persona en lo mismo, con sus puntos revertidos: la cuenta que queda vota lo que su fusionada ya votó y cuenta el de la que entra (el
--       que la persona puede cambiar o quitar), no los dos. (d) «Útil»: reviews_utiles cuenta una marca por persona (la de una cuenta fusionada cuenta por la
--       cuenta en que terminó, y solo si esa no marcó), y persona_una_vez recalcula las reseñas de un tercero que marcaron sus fusionadas (las de la
--       persona las recalcula lib/datos/fusionar.ts, como desde la 0244).
--   (3) En cadena: lo de (1) y (2) mira la persona entera (sus_cuentas de la que queda), no solo el par. Lo de la 0254 (com_votos_fusion y _vuelta con la
--       persona entera, el «útil» de la cadena) ya lo hacía: (3) de LAUNCH quedó cerrado por la 0254, comprobado en fusion9b (2b, E5 → D5, G5 → H5).
--   (4) pts_primera_rec_revisar: la «primera recomendación» (+50) que abrió un voto que deja de contar por ser de la misma persona (el de la que se va a lo
--       de la que queda, o el doble a lo de un tercero) se devuelve con su asiento inverso (motivo 'fusion'; el libro es solo inserción): si sin esos votos
--       no junta 3 que cuentan (de cuentas que no comparten dispositivo con quien recomendó, como lib/puntos.ts › primeraRecomendacion) y con ellos sí. La
--       llaman com_votos_fusion, com_votos_fusion_vuelta (redefinidas enteras: lo de la 0254 igual, y esto al final; «p» suma también lo devuelto) y
--       persona_una_vez. lib/puntos.ts la vuelve a dar si después junta 3 votos que sí cuentan (su último asiento es ese reverso).
--   users_fusionada_una_vez: persona_una_vez corre en la MISMA sentencia que cierra la cuenta (after update of merged_into, de nula a una cuenta), así la
--   corre también la fusión de la app anterior durante el despliegue, y recalcula ahí las cifras de la Comunidad de cada cuenta de la persona (fusionar ya
--   no las recalcula aparte). Y una vez aquí, para las personas que ya tenían cuentas juntadas (el sandbox; ver «Lo que esperan…»).
--   Revisión de Fable: (M1) pts_restaurar_objetivo no devuelve, al volver a verse algo oculto, los puntos de un voto que ya no cuenta ni la primera
--   recomendación sin sus 3 votos por un voto de la misma persona (R1: la que perdió un voto que alguien quitó, sí); (M2) com_votar y com_votes_antes: el voto
--   de la que queda que no contaba por el mismo teléfono pasa a valer por la persona cuando lo quita o lo cambia (R2: al cambiarlo, solo si el suyo puede
--   contar); (R3) pts_primera_rec_otra_vez: la +50 devuelta vuelve en la cuenta de ahora de quien recomendó.
--   Medido (base local de pruebas, una persona con D de 3 000 seguidores y 3 000 seguidos y H con la mitad de cada uno, más 3 000 votos de D y 1 500 de H a lo
--   mismo y 1 000 «útil»; en una transacción que se deshace, con las cifras de las tablas al día): la fusión de antes ~0,6 s; con la 0264, 2,6–3,8 s (los 4 500
--   dobles que deja de contar: ~0,3 s los seguimientos, ~1 s los votos con sus disparadores, ~0,5 s sus puntos). Con «= any» por fila en vez de la llave
--   (follows_fin_antes y com_votes_antes) eran 16–24 s: el plan podía leer todos los seguimientos o votos de cada cuenta por cada fila. «Útil» de una reseña
--   con 5 000 marcas: 5,8 ms (antes 3,8 ms); votar (com_votar) sin cuentas juntadas: 1,38 ms por voto (antes 1,46 ms).
-- Lo que esperan las lecturas y las escrituras: el «add column» (dos columnas nulas sin valor por omisión: solo el catálogo) toma ACCESS EXCLUSIVE sobre
-- follows hasta el commit, y el relleno de abajo corre dentro de esa misma transacción (con follows y users tomadas): solo vale con la base casi vacía (el
-- sandbox; producción, vacía hasta la fase 9); con una base grande, el relleno va en una migración aparte, por tandas; el check va «not valid» (no recorre la tabla; se exige a lo que se escribe), dentro de un «do» para ser
-- idempotente; los disparadores nuevos y el de users se crean con su tabla bloqueada un instante; las funciones, un instante cada una. El relleno lee solo
-- las fusionadas (users_fusionadas_idx) y lo de cada persona por sus índices (follows_pkey, follows_target_idx, com_votes_persona_idx,
-- review_helpful_user_id_purga_idx): en el sandbox, milisegundos; producción, vacía hasta la fase 9. Con el tope de migracionConTope: si una tabla está
-- ocupada al pedir su candado, falla en 5 s sin aplicar nada y migrar.sh reintenta.
-- compatible: las columnas son nulas y nuevas (la app anterior no las nombra: sus insert dejan el seguimiento vivo y sus lecturas, sin «ended_at is null»,
-- cuentan también los terminados en sus listas y conteos en vivo, solo durante el despliegue; las cifras guardadas, following_n y followers_n, ya los
-- dejan fuera). follows_comunidad, com_perfil_recalcular, com_votes_antes, com_votar, com_votos_fusion, com_votos_fusion_vuelta y reviews_utiles con la
-- misma firma: con la app anterior dan lo mismo salvo con cuentas juntadas (un seguimiento terminado no cuenta; un voto nuevo deja sin contar el de su
-- otra cuenta en lo mismo; «útil» cuenta una vez por persona; «p» suma la primera recomendación devuelta). Su fusión cierra la cuenta con el mismo update de
-- users, así que el disparador nuevo hace lo mismo con ella. Su primeraRecomendacion sigue sin volver a dar la que la fusión devolvió (solo en esa ventana).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) El estado de un seguimiento que la fusión termina.
alter table follows add column if not exists ended_at timestamptz, add column if not exists ended_reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'follows_fin_ck') then
    alter table follows add constraint follows_fin_ck check ((ended_at is null) = (ended_reason is null) and (ended_reason is null or ended_reason = 'fusion')) not valid;
  end if;
end $$;

-- La persona de una cuenta: la cuenta en que terminó y sus fusionadas, en cadena (lo mismo que sus_cuentas(cuenta_que_queda(uid)), como uuid[]). En plpgsql
-- y con la consulta en cadena aquí mismo, para que su plan quede guardado en la sesión: los disparadores de abajo la piden POR FILA, en una sentencia nueva
-- cada vez, y una función SQL como sus_cuentas (que llama a fusionadas_en) se vuelve a preparar en cada sentencia que la llama.
create or replace function persona_de(uid uuid) returns uuid[] language plpgsql stable as $$
declare r uuid := cuenta_que_queda(uid);
begin
  if r is null then return '{}'::uuid[]; end if;
  return array(with recursive f (id, nivel) as (select u.id, 1 from users u where u.merged_into = r
                                              union all select u.id, f.nivel + 1 from f join users u on u.merged_into = f.id where f.nivel < 20)
               select r union select f.id from f);
end $$;

-- Nace vivo; termina solo si es de la misma persona o si la persona lo cuenta dos veces (lo mira en la fila); nunca vuelve. Cada «existe» va por la llave
-- de follows (quien sigue, tipo, a quién), una búsqueda por cuenta de la persona, en un bucle: con «= any» o con un «join» a unnest(…) el plan podía tomar
-- el índice de quien sigue (todos sus seguimientos), el de a quién se sigue (todos sus seguidores) o recorrer follows, y hacerlo POR CADA FILA (medido: 3 000
-- seguimientos dobles, 16–24 s según el plan que tocara; con la llave entera, 0,3–0,9 s).
create or replace function follows_fin_antes() returns trigger language plpgsql as $$
declare rf uuid; rt uuid; z uuid;
begin
  if tg_op = 'INSERT' then raise exception 'un seguimiento nace vivo'; end if;
  if old.ended_at is not null then raise exception 'un seguimiento terminado no vuelve ni cambia'; end if;
  rf := cuenta_que_queda(new.follower_user_id);
  if new.target_kind = 'user' then
    rt := cuenta_que_queda(new.target_id::uuid);
    if rt = rf then return new; end if;                                        -- (i) entre cuentas de la misma persona
    foreach z in array persona_de(rt) loop                                     -- (ii) sigue a otra cuenta de esa persona
      continue when z::text = new.target_id;
      if exists (select 1 from follows y where y.follower_user_id = new.follower_user_id and y.target_kind = 'user' and y.target_id = z::text and y.ended_at is null) then return new; end if;
    end loop;
  end if;
  foreach z in array persona_de(rf) loop                                       -- (iii) otra cuenta suya lo sigue
    continue when z = new.follower_user_id;
    if exists (select 1 from follows y where y.follower_user_id = z and y.target_kind = new.target_kind and y.target_id = new.target_id and y.ended_at is null) then return new; end if;
  end loop;
  raise exception 'un seguimiento solo termina si es de la misma persona o si la persona lo cuenta dos veces (fusión de cuentas)';
end $$;
drop trigger if exists follows_fin_nace on follows;
create trigger follows_fin_nace before insert on follows for each row when (new.ended_at is not null or new.ended_reason is not null) execute function follows_fin_antes();
drop trigger if exists follows_fin_antes on follows;
create trigger follows_fin_antes before update of ended_at, ended_reason on follows for each row
  when (old.ended_at is distinct from new.ended_at or old.ended_reason is distinct from new.ended_reason) execute function follows_fin_antes();

-- Las cifras de quien sigue y de a quién sigue (0244), sin los seguimientos terminados: no resta al borrar o cambiar una fila que ya no contaba (la purga
-- borra las filas de la persona), no suma la que llega terminada, y lo que termina lo cuenta persona_una_vez por conjuntos (no aquí: este disparador no
-- corre con un update solo de ended_at, y si corriera, no hace nada).
create or replace function follows_comunidad() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and fusion_en_curso(old.follower_user_id, new.follower_user_id) then return null; end if;
  if tg_op = 'UPDATE' and old.follower_user_id = new.follower_user_id and old.target_kind = 'user' and new.target_kind = 'user' then
    if fusion_en_curso(old.target_id::uuid, new.target_id::uuid) then return null; end if;
  end if;
  if tg_op = 'UPDATE' and old.ended_at is null and new.ended_at is not null then return null; end if;
  if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' and old.ended_at is null then
    perform com_perfil_suma(old.follower_user_id, 'following_n', -1);
    if tg_op = 'DELETE' or new.target_kind <> 'user' or new.target_id <> old.target_id then perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1); end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.target_kind = 'user' and new.ended_at is null then
    perform com_perfil_suma(new.follower_user_id, 'following_n', 1);
    if tg_op = 'INSERT' or old.target_kind <> 'user' or old.target_id <> new.target_id then perform com_perfil_suma(new.target_id::uuid, 'followers_n', 1); end if;
  end if;
  return null;
end $$;

-- Las cifras de la Comunidad de UNA cuenta desde sus filas (0240), sin los seguimientos terminados.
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
      following_n = (select count(*)::int from follows f where f.follower_user_id = uid and f.target_kind = 'user' and f.ended_at is null),
      followers_n = (select count(*)::int from follows f where f.target_kind = 'user' and f.target_id = uid::text and f.ended_at is null),
      posts_n = (select count(*)::int from com_posts p where p.author_user_id = uid and p.status = 'visible'),
      answers_best_n = (select count(*)::int from com_comments k where k.author_user_id = uid and exists (select 1 from com_posts p where p.id = k.post_id and p.best_comment_id = k.id))
    where user_id = uid;
  perform com_derivados_salir(prev);
end $$;

-- (2b) El voto: lo de la 0254, y además deja de contar cuando otra cuenta de la misma persona votó lo mismo; al votar, la regla del mismo dispositivo
-- no mira a las otras cuentas de la persona (com_votar deja sin contar el suyo).
create or replace function com_votes_antes() returns trigger language plpgsql as $$
declare autor uuid; existe boolean; rv uuid; ra uuid; rp uuid;
begin
  if tg_op = 'UPDATE' then
    if (new.target_kind, new.target_id, new.user_id) is distinct from (old.target_kind, old.target_id, old.user_id) or new.device is distinct from old.device then
      raise exception 'un voto no cambia de destino, persona ni dispositivo';
    end if;
    -- 0244/0246 · Dentro de la fusión de una cuenta en la otra, el voto entre las dos deja de contar (en los dos sentidos).
    -- 0254 · Con toda la persona (en cadena): la cuenta en que terminó quien votó (rv) y la de la autora (ra). Deja de contar si son la misma persona
    -- o si es la fusión de una en la otra. Nunca vuelve a contar por aquí.
    if old.counted and not new.counted then
      if old.target_kind = 'post' then
        select p.author_user_id into autor from com_posts p where p.id = old.target_id;
      else
        select c.author_user_id into autor from com_comments c where c.id = old.target_id;
      end if;
      rv := cuenta_que_queda(old.user_id);
      ra := cuenta_que_queda(autor);
      if fusion_en_curso(rv, ra) or fusion_en_curso(ra, rv) or rv = ra then
        new.updated_at := now();
        return new;
      end if;
      -- 0264 · Un voto por persona: otra cuenta de la misma persona (en cadena) votó lo mismo. Por la llave entera de com_votes, una búsqueda por cuenta suya
      -- en un bucle (con «= any» el plan podía leer todos los votos de lo votado por cada fila).
      foreach rp in array persona_de(rv) loop
        continue when rp = old.user_id;
        if exists (select 1 from com_votes o where o.target_kind = old.target_kind and o.target_id = old.target_id and o.user_id = rp) then
          new.updated_at := now();
          return new;
        end if;
      end loop;
    end if;
    -- 0264 (revisión de Fable, M2) · Y un voto que no contaba vuelve a contar SOLO si hoy contaría al votar: no es lo propio (la autora no es de su persona),
    -- ninguna otra cuenta de su persona tiene un voto que cuente en lo mismo y ninguna otra persona votó lo mismo desde su teléfono (la regla del mismo
    -- dispositivo, con su candado). Lo pide com_votar cuando la persona quita o cambia el voto que no contaba porque contaba el de su otra cuenta (las dos
    -- votaron desde el mismo teléfono antes de juntarlas). Un voto callado por otra persona del mismo teléfono sigue callado.
    if not old.counted and new.counted then
      if old.target_kind = 'post' then
        select p.author_user_id into autor from com_posts p where p.id = old.target_id;
      else
        select c.author_user_id into autor from com_comments c where c.id = old.target_id;
      end if;
      rv := cuenta_que_queda(old.user_id);
      if rv is distinct from cuenta_que_queda(autor) then
        existe := false;
        foreach rp in array persona_de(rv) loop
          continue when rp = old.user_id;
          if exists (select 1 from com_votes o where o.target_kind = old.target_kind and o.target_id = old.target_id and o.user_id = rp and o.counted) then existe := true; end if;
        end loop;
        if not existe and old.device is not null then
          perform pg_advisory_xact_lock(hashtextextended('com_voto:' || old.target_kind || ':' || old.target_id || ':' || old.device::text, 0));
          existe := exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv
                              and o.target_kind = old.target_kind and o.target_id = old.target_id and o.device = old.device and o.user_id <> old.user_id);
        end if;
        if not existe then
          new.updated_at := now();
          return new;
        end if;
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
  -- 0254 · Lo de su otra cuenta (fusionada en esta, en cadena) también es suyo.
  if cuenta_que_queda(autor) = cuenta_que_queda(new.user_id) then raise exception 'lo propio no se vota'; end if;
  if new.device is null then
    new.counted := true;
  else
    -- Dos cuentas del mismo dispositivo votando lo mismo a la vez: una sola cuenta (candado por destino y dispositivo). 0264 · Sin las otras cuentas de
    -- la misma persona: su voto deja de contar con este (com_votar), uno por persona.
    rv := cuenta_que_queda(new.user_id);
    perform pg_advisory_xact_lock(hashtextextended('com_voto:' || new.target_kind || ':' || new.target_id || ':' || new.device::text, 0));
    new.counted := not exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv
                                 and o.target_kind = new.target_kind and o.target_id = new.target_id and o.device = new.device and o.user_id <> new.user_id);
  end if;
  return new;
end $$;

-- (4) La primera recomendación (+50) que abrió un voto que acaba de dejar de contar por ser de la misma persona. tk/ti/tu: el tipo, el id y quién votó, de
-- cada voto + que dejó de contar. Por lo votado (points_entries_objetivo_idx), el último asiento de cada cadena; si está en positivo y sin esos votos no
-- junta 3 que cuentan (sin los de cuentas que comparten dispositivo con quien recomendó, como primeraRecomendacion) y con ellos sí, se devuelve con su
-- asiento inverso (motivo 'fusion'). Los candados como primeraRecomendacion: primero pts:<cuenta> y después pts:<ciudad:negocio>. Devuelve lo restado.
create or replace function pts_primera_rec_revisar(tk text[], ti bigint[], tu uuid[]) returns integer language plpgsql as $$
declare r record; e points_entries; autor uuid; n integer; q integer; t integer := 0;
begin
  for r in select z.k, z.i, array_agg(z.u) as us from unnest(tk, ti, tu) z (k, i, u) where z.k is not null group by z.k, z.i order by z.k, z.i loop
    for e in select distinct on (pe.user_id) pe.* from points_entries pe
              where pe.target_kind = case r.k when 'post' then 'com_post' else 'com_comment' end and pe.target_id = r.i::text and pe.rule_key = 'primera_rec'
              order by pe.user_id, pe.id desc loop
      continue when e.delta <= 0;
      perform pg_advisory_xact_lock(hashtextextended('pts:' || e.user_id::text, 0));
      perform pg_advisory_xact_lock(hashtextextended('pts:' || e.ref_id, 0));
      if r.k = 'post' then select p.author_user_id into autor from com_posts p where p.id = r.i; else select c.author_user_id into autor from com_comments c where c.id = r.i; end if;
      select count(*) filter (where v.counted), count(*) filter (where not v.counted and v.user_id = any (r.us)) into n, q
        from com_votes v where v.target_kind = r.k and v.target_id = r.i and v.v = 1 and (v.counted or v.user_id = any (r.us)) and not pts_mismo_dispositivo(v.user_id, autor, v.device);
      if n < 3 and n + q >= 3 then t := t + pts_revertir(e.user_id, e.ref_kind, e.ref_id, 'fusion'); end if;
    end loop;
  end loop;
  return t;
end $$;

-- (4) Revisión de Fable (M1) · Volver a verse (apelación levantada, el equipo lo restaura, «Deshacer» del borrado) devuelve lo que se restó al ocultar o borrar
-- (0102), pero ya no lo que dejó de valer mientras no se veía: el asiento de un voto vuelve solo si ese voto sigue ahí, es + y cuenta (la fusión lo pudo dejar
-- sin contar —su reverso no se hizo: el asiento ya estaba en negativo— o quien votó lo quitó o lo cambió); y la primera recomendación (+50) no vuelve si
-- lo que le falta para sus 3 votos + que cuentan es un voto que dejó de contar por ser de la misma persona (de la autora, o el doble de alguien: la fusión de
-- cuentas). Revisión de Fable (R1) · Si le falta porque alguien quitó su voto (o lo calla otra persona de su teléfono), vuelve como siempre: una +50 ganada no
-- se pierde por eso (la 0102 la devolvía; la primera versión de la 0264 no). Sin los de cuentas que comparten dispositivo con quien recomendó, como
-- primeraRecomendacion. Lo demás, igual que la 0102.
create or replace function pts_restaurar_objetivo(tk text, tid text) returns integer language plpgsql as $$
declare e points_entries; t int := 0; tz text; prev text; autor uuid; n integer; q integer;
begin
  for e in select distinct on (user_id, rule_key, ref_kind, ref_id) * from points_entries where target_kind = tk and target_id = tid order by user_id, rule_key, ref_kind, ref_id, id desc loop
    if e.delta < 0 and e.motive = 'reverso' and e.reason in ('oculto', 'borrado') then
      if e.ref_kind = 'com_vote' then
        continue when not exists (select 1 from com_votes v where v.target_kind = split_part(e.ref_id, ':', 1) and v.target_id = split_part(e.ref_id, ':', 2)::bigint
                                    and v.user_id = split_part(e.ref_id, ':', 3)::uuid and v.v = 1 and v.counted);
      elsif e.rule_key = 'primera_rec' then
        if tk = 'com_post' then select p.author_user_id into autor from com_posts p where p.id = tid::bigint; else select c.author_user_id into autor from com_comments c where c.id = tid::bigint; end if;
        select count(*) filter (where v.counted)::integer,
               count(*) filter (where not v.counted and (cuenta_que_queda(v.user_id) = cuenta_que_queda(autor)
                                  or exists (select 1 from com_votes w where w.target_kind = v.target_kind and w.target_id = v.target_id and w.user_id <> v.user_id
                                               and w.user_id = any (persona_de(v.user_id)))))::integer
          into n, q
          from com_votes v where v.target_kind = case tk when 'com_post' then 'post' else 'comment' end and v.target_id = tid::bigint
           and v.v = 1 and not pts_mismo_dispositivo(v.user_id, autor, v.device);
        continue when n < 3 and n + q >= 3;
      end if;
      perform pg_advisory_xact_lock(hashtextextended('pts:' || e.user_id::text, 0));
      select coalesce(c.timezone, 'America/New_York') into tz from cities c where c.id = e.city_id;
      prev := pts_entrar();
      insert into points_entries (user_id, city_id, delta, rule_key, motive, ref_kind, ref_id, target_kind, target_id, tab, month_key, reverses_id, reason, local_day)
        values (e.user_id, e.city_id, -e.delta, e.rule_key, 'restaurado', e.ref_kind, e.ref_id, e.target_kind, e.target_id, e.tab, e.month_key, e.id, 'restaurado', (now() at time zone coalesce(tz, 'America/New_York'))::date);
      perform pts_salir(prev);
      t := t - e.delta;
    end if;
  end loop;
  return t;
end $$;

-- (4) Revisión de Fable (R3) · Volver a dar la +50 que devolvió la fusión, en la cuenta de AHORA de quien recomendó (uid): los puntos, el rango y la Tabla son
-- de cada cuenta (points_entries_despues suma en la suya, pts_rango y miRango leen la suya: lo de una fusionada no le llega a la que queda). El reverso «fusion»
-- (rev) puede estar en otra cuenta de su persona (la recomendación pasó con la fusión y el asiento se quedó donde se dio): el asiento nuevo se encadena a él,
-- porque points_entries_primera_rec deja UNA sola sin reverso por negocio y ciudad (una cadena nueva en uid chocaría). rev tiene que ser el último de su
-- cadena (nadie lo encadenó: points_entries_reverso). Lo demás como pts_sumar: idempotente, con el tope del día y el candado de la persona. La llama
-- lib/puntos.ts › primeraRecomendacion con el reverso que encontró en la persona y después de contar los 3 votos.
create or replace function pts_primera_rec_otra_vez(uid uuid, rid text, tk text, tid text, rev bigint) returns integer language plpgsql as $$
declare r record; ult record; ciudad text; tz text; dia date; hoy int; d int; prev text;
begin
  if uid is null then raise exception 'los puntos son de una persona (la cuenta oficial no gana puntos)'; end if;
  if not exists (select 1 from points_entries e where e.id = rev and e.rule_key = 'primera_rec' and e.ref_kind = 'primera_rec' and e.ref_id = rid
                   and e.motive = 'reverso' and e.reason = 'fusion' and e.user_id = any (persona_de(uid))
                   and not exists (select 1 from points_entries x where x.reverses_id = e.id)) then
    raise exception 'pts_primera_rec_otra_vez: no es el último reverso «fusion» de esa primera recomendación en la persona';
  end if;
  select points, enabled into r from points_rules where key = 'primera_rec';
  if r is null or not r.enabled or r.points <= 0 then return 0; end if;
  select u.home_city_id, coalesce(c.timezone, 'America/New_York') into ciudad, tz from users u left join cities c on c.id = u.home_city_id where u.id = uid;
  if ciudad is null then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('pts:' || uid::text, 0));
  select id, delta into ult from points_entries where user_id = uid and ref_kind = 'primera_rec' and ref_id = rid and rule_key = 'primera_rec' order by id desc limit 1;
  if ult.id is not null and ult.delta > 0 then return 0; end if;
  dia := (now() at time zone tz)::date;
  select coalesce(sum(delta), 0) into hoy from points_entries where user_id = uid and local_day = dia and motive = 'regla' and delta > 0;
  d := least(r.points, pts_tope() - hoy);
  if d <= 0 then return 0; end if;
  prev := pts_entrar();
  insert into points_entries (user_id, city_id, delta, rule_key, motive, ref_kind, ref_id, target_kind, target_id, tab, month_key, reverses_id, local_day)
    values (uid, ciudad, d, 'primera_rec', 'regla', 'primera_rec', rid, tk, tid, 'rec', date_trunc('month', dia)::date, coalesce(ult.id, rev), dia);
  perform pts_salir(prev);
  return d;
end $$;

-- (4) com_votos_fusion y com_votos_fusion_vuelta: lo de la 0254 igual (toda la persona, en cadena; los puntos de cada voto una vez en la cuenta que los
-- recibió) y, al final, la primera recomendación que abrieron esos votos. «p» suma lo devuelto de los votos y de la primera recomendación.
create or replace function com_votos_fusion(de uuid, a uuid) returns table (n integer, p integer) language plpgsql as $$
declare lado uuid[]; persona uuid[]; nn integer; pp integer; tk text[]; ti bigint[]; tu uuid[];
begin
  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion: solo dentro de la fusión de esa cuenta a esa otra'; end if;
  lado := array(select a union all select f.id from fusionadas_en(a) f);
  persona := array(select de union all select f.id from fusionadas_en(de) f) || lado;
  persona := array(select z from unnest(persona) z order by 1); -- revisión de Fable (M2): los candados pts:<cuenta> en orden de id, como pts_revertir_objetivo
  with x as (
      update com_votes v set counted = false
       where v.user_id = any (persona) and v.counted
         and case v.target_kind when 'post' then exists (select 1 from com_posts cp where cp.id = v.target_id and cp.author_user_id = any (lado))
                                else exists (select 1 from com_comments ck where ck.id = v.target_id and ck.author_user_id = any (lado)) end
      returning v.target_kind, v.target_id, v.user_id, v.v)
    select count(*)::integer, coalesce(sum(case when x.v = 1 then (select coalesce(sum(pts_revertir(z.id, 'com_vote', x.target_kind || ':' || x.target_id || ':' || x.user_id::text, 'voto')), 0) from unnest(persona) z (id)) else 0 end), 0)::integer,
           array_agg(x.target_kind) filter (where x.v = 1), array_agg(x.target_id) filter (where x.v = 1), array_agg(x.user_id) filter (where x.v = 1)
      into nn, pp, tk, ti, tu from x;
  -- 0264 · La primera recomendación que abrió el voto de la misma persona.
  pp := pp + pts_primera_rec_revisar(tk, ti, tu);
  return query select nn, pp;
end $$;

create or replace function com_votos_fusion_vuelta(de uuid, a uuid) returns table (n integer, p integer) language plpgsql as $$
declare lado uuid[]; persona uuid[]; nn integer; pp integer; tk text[]; ti bigint[]; tu uuid[];
begin
  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion_vuelta: solo dentro de la fusión de esa cuenta a esa otra'; end if;
  lado := array(select de union all select f.id from fusionadas_en(de) f);
  persona := lado || array(select a union all select f.id from fusionadas_en(a) f);
  persona := array(select z from unnest(persona) z order by 1); -- revisión de Fable (M2): los candados pts:<cuenta> en orden de id, como pts_revertir_objetivo
  with x as (
      update com_votes v set counted = false
       where v.user_id = any (persona) and v.counted
         and case v.target_kind when 'post' then exists (select 1 from com_posts cp where cp.id = v.target_id and cp.author_user_id = any (lado))
                                else exists (select 1 from com_comments ck where ck.id = v.target_id and ck.author_user_id = any (lado)) end
      returning v.target_kind, v.target_id, v.user_id, v.v)
    select count(*)::integer, coalesce(sum(case when x.v = 1 then (select coalesce(sum(pts_revertir(z.id, 'com_vote', x.target_kind || ':' || x.target_id || ':' || x.user_id::text, 'voto')), 0) from unnest(persona) z (id)) else 0 end), 0)::integer,
           array_agg(x.target_kind) filter (where x.v = 1), array_agg(x.target_id) filter (where x.v = 1), array_agg(x.user_id) filter (where x.v = 1)
      into nn, pp, tk, ti, tu from x;
  -- 0264 · La primera recomendación que abrió el voto de la misma persona.
  pp := pp + pts_primera_rec_revisar(tk, ti, tu);
  return query select nn, pp;
end $$;

-- (2c) El toque de voto (0098): lo mismo, y lo que la persona hace con su voto vale por la persona. Un voto NUEVO que cuenta deja sin contar el de las otras
-- cuentas de la misma persona en lo mismo (la cuenta en que terminó y sus fusionadas, en cadena; por la llave de com_votes), con los puntos que dieron
-- revertidos en la persona del autor (la referencia de puntosDelVoto). Revisión de Fable (M2) · Y si su voto NO contaba porque contaba el de otra cuenta suya
-- (las dos votaron desde el mismo teléfono antes de juntarlas: la regla del dispositivo calló el segundo) y lo quita o lo cambia, el de la otra cuenta deja
-- de contar igual (sus puntos devueltos): al quitarlo, la persona ya no tiene voto ahí; al cambiarlo, el suyo pasa a contar si hoy contaría al votar
-- (com_votes_antes lo decide). Una cuenta sin otras cuentas juntadas no lee nada más que su índice de fusionadas (vacío).
create or replace function com_votar(k text, t bigint, u uuid, v smallint, dev uuid) returns smallint language plpgsql as $$
declare ya smallint; cuenta boolean; dv uuid; toca boolean; rv uuid; otras uuid[]; autor uuid; qu uuid[]; qv smallint[]; z record;
begin
  if k not in ('post', 'comment') or v not in (-1, 1) then raise exception 'voto no válido'; end if;
  perform pg_advisory_xact_lock(hashtextextended('com_toque:' || k || ':' || t || ':' || u::text, 0));
  select x.v, x.counted, x.device into ya, cuenta, dv from com_votes x where x.target_kind = k and x.target_id = t and x.user_id = u;
  if ya is null then
    insert into com_votes (target_kind, target_id, user_id, v, device) values (k, t, u, v, dev);
    select x.counted into cuenta from com_votes x where x.target_kind = k and x.target_id = t and x.user_id = u;
  end if;
  -- 0264 · Un voto por persona: el nuevo que cuenta, o el que no contaba y la persona quita (la persona se queda sin voto ahí).
  toca := (ya is null and cuenta) or (ya = v and not cuenta);
  -- Revisión de Fable (R2) · O el que no contaba y la persona cambia de signo, SOLO si el suyo va a poder contar (la misma comprobación que com_votes_antes:
  -- no es lo propio y nadie de otra persona votó lo mismo desde su teléfono). Si no puede (lo calla otra persona de su teléfono), el de su otra cuenta sigue
  -- contando: la persona no se queda sin ningún voto contado.
  if ya is not null and ya <> v and not cuenta then
    if k = 'post' then select p.author_user_id into autor from com_posts p where p.id = t; else select c.author_user_id into autor from com_comments c where c.id = t; end if;
    rv := cuenta_que_queda(u);
    toca := rv is distinct from cuenta_que_queda(autor);
    if toca and dv is not null then
      perform pg_advisory_xact_lock(hashtextextended('com_voto:' || k || ':' || t || ':' || dv::text, 0));
      toca := not exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv and o.target_kind = k and o.target_id = t and o.device = dv and o.user_id <> u);
    end if;
  end if;
  if toca then
    otras := array(select x from unnest(persona_de(u)) x where x <> u);
    if cardinality(otras) > 0 then
      with q as (update com_votes o set counted = false where o.target_kind = k and o.target_id = t and o.user_id = any (otras) and o.counted returning o.user_id, o.v)
        select array_agg(q.user_id), array_agg(q.v) into qu, qv from q;
      if qu is not null then
        if k = 'post' then select p.author_user_id into autor from com_posts p where p.id = t; else select c.author_user_id into autor from com_comments c where c.id = t; end if;
        for z in select a.u, a.v from unnest(qu, qv) a (u, v) where a.v = 1 order by a.u loop
          perform pts_revertir_persona(autor, 'com_vote', k || ':' || t || ':' || z.u::text, 'voto');
        end loop;
      end if;
    end if;
  end if;
  if ya = v then
    delete from com_votes where target_kind = k and target_id = t and user_id = u;
    return 0;
  elsif ya is not null then
    -- Revisión de Fable (M2) · Si el de su otra cuenta dejó de contar aquí, el suyo pide contar (com_votes_antes solo lo deja si hoy contaría al votar).
    update com_votes set v = com_votar.v, counted = counted or (qu is not null) where target_kind = k and target_id = t and user_id = u;
  end if;
  return v;
end $$;

-- (2d) «Útil» de una reseña: una marca por persona, sin las de la persona de la autora (0246). Solo la marca de una cuenta fusionada puede repetir a una
-- persona (una cuenta que no se fusionó es su propia persona): esas, por users_fusionadas_idx, cuentan por la cuenta en que terminaron y solo si esa no
-- marcó ya. Las demás, por la llave de review_helpful, como antes (sin leer users por cada marca: medido con 5 000 marcas).
create or replace function reviews_utiles(rid bigint) returns integer language sql stable as $$
  with h as (select h.user_id from review_helpful h
              where h.review_id = rid
                and not (h.user_id = any (array(select p.id from reviews r cross join lateral (select cuenta_que_queda(r.user_id) as raiz) q
                                                  cross join lateral (select q.raiz as id union all select f.id from fusionadas_en(q.raiz) f) p where r.id = rid)))),
       m as (select cuenta_que_queda(h.user_id) as raiz from h where h.user_id in (select u.id from users u where u.merged_into is not null))
  select ((select count(*) from h) - (select count(*) from m) + (select count(distinct m.raiz) from m where not exists (select 1 from h x where x.user_id = m.raiz)))::integer
$$;

-- (1)–(4) Una persona, una vez: lo que cuenta a la persona de raiz dos veces deja de contar (un estado). raiz = la cuenta en que terminó (no fusionada);
-- cuentas = ella y sus fusionadas (en cadena). Solo lo que toca a una fusionada puede ser doble (la que queda no se sigue ni vota dos veces a sí misma), así
-- que cada paso lee lo de sus fusionadas por su índice y, para eso, lo de la persona por su llave (una búsqueda por cuenta suya: unnest … join, nunca
-- «= any» sobre el índice de lo seguido o lo votado, que puede leer todos sus seguidores o votos). Idempotente: lo que ya no contaba no se vuelve a tocar.
create or replace function persona_una_vez(raiz uuid) returns void language plpgsql as $$
declare cuentas text[]; cu uuid[]; otras uuid[]; r record; prev text; fu uuid[]; fk text[]; ft text[]; vk text[]; vi bigint[]; vu uuid[]; vv smallint[]; xk text[]; xi bigint[]; xu uuid[];
begin
  if raiz is null then return; end if;
  cuentas := sus_cuentas(raiz);
  cu := cuentas::uuid[];
  otras := array(select x::uuid from unnest(cuentas) x where x <> raiz::text order by 1);
  if cardinality(otras) = 0 then return; end if;
  -- (1) Los seguimientos: (i) entre cuentas de la persona; (ii) de un tercero a más de una cuenta suya (sigue a la que queda, si la sigue; si no, a la
  -- primera); (iii) de más de una cuenta suya a lo mismo (desde la que queda, si lo sigue; si no, desde la primera).
  with dentro as (
         select f.follower_user_id, f.target_kind, f.target_id from follows f
          where f.follower_user_id = any (cu) and f.target_kind = 'user' and f.target_id = any (cuentas) and f.ended_at is null),
       terceros as (
         select distinct f.follower_user_id as u from follows f
          where f.target_kind = 'user' and f.target_id = any (otras::text[]) and f.ended_at is null and not (f.follower_user_id = any (cu))),
       a_la_persona as (
         select f.follower_user_id, f.target_kind, f.target_id,
                row_number() over (partition by f.follower_user_id order by f.target_id = raiz::text desc, f.created_at, f.target_id) as k
           from terceros t cross join unnest(cuentas) p (id) join follows f on f.follower_user_id = t.u and f.target_kind = 'user' and f.target_id = p.id and f.ended_at is null),
       destinos as (
         select distinct f.target_kind, f.target_id from follows f
          where f.follower_user_id = any (otras) and f.ended_at is null and not (f.target_kind = 'user' and f.target_id = any (cuentas))),
       desde_la_persona as (
         select f.follower_user_id, f.target_kind, f.target_id,
                row_number() over (partition by f.target_kind, f.target_id order by f.follower_user_id = raiz desc, f.created_at, f.follower_user_id) as k
           from destinos d cross join unnest(cu) p (id) join follows f on f.follower_user_id = p.id and f.target_kind = d.target_kind and f.target_id = d.target_id and f.ended_at is null),
       fin as (
         select follower_user_id, target_kind, target_id from dentro
         union select follower_user_id, target_kind, target_id from a_la_persona where k > 1
         union select follower_user_id, target_kind, target_id from desde_la_persona where k > 1),
       x as (
         update follows f set ended_at = now(), ended_reason = 'fusion' from fin
          where f.follower_user_id = fin.follower_user_id and f.target_kind = fin.target_kind and f.target_id = fin.target_id and f.ended_at is null
         returning f.follower_user_id, f.target_kind, f.target_id)
  select array_agg(x.follower_user_id), array_agg(x.target_kind), array_agg(x.target_id) into fu, fk, ft from x;
  -- Las cifras: a cada tercero, la suya una vez, por conjuntos (los perfiles con candado en orden de cuenta, como los toma com_perfil_suma de a uno; con
  -- la marca de los derivados); la persona, recalculada entera desde sus filas. Medido: 3 000 terceros, de 0,77 s (uno por uno) a ~0,1 s.
  prev := com_derivados_entrar();
  perform 1 from community_profiles p
    where p.user_id = any (array(select z.u from unnest(fu, fk) z (u, k) where z.k = 'user' and not (z.u = any (cu))
                                 union select z.t::uuid from unnest(ft, fk) z (t, k) where z.k = 'user' and not (z.t = any (cuentas))))
    order by p.user_id for update;
  update community_profiles p set following_n = greatest(p.following_n - z.n, 0)
    from (select z.u, count(*)::int as n from unnest(fu, fk) z (u, k) where z.k = 'user' and not (z.u = any (cu)) group by z.u) z where p.user_id = z.u;
  update community_profiles p set followers_n = greatest(p.followers_n - z.n, 0)
    from (select z.t::uuid as u, count(*)::int as n from unnest(ft, fk) z (t, k) where z.k = 'user' and not (z.t = any (cuentas)) group by z.t) z where p.user_id = z.u;
  perform com_derivados_salir(prev);
  for r in select z::uuid as u from unnest(cuentas) z order by 1 loop perform com_perfil_recalcular(r.u); end loop;
  -- (2a) Los votos: de lo que votaron sus fusionadas (y aún cuenta), si dos o más cuentas de la persona votaron lo mismo, cuenta uno (el de la que queda;
  -- si no votó, el más viejo).
  with t as (select distinct v.target_kind, v.target_id from com_votes v where v.user_id = any (otras) and v.counted),
       d as (
         select v.target_kind, v.target_id, v.user_id,
                row_number() over (partition by v.target_kind, v.target_id order by v.user_id = raiz desc, v.created_at, v.user_id) as k
           from t cross join unnest(cu) p (id) join com_votes v on v.target_kind = t.target_kind and v.target_id = t.target_id and v.user_id = p.id and v.counted),
       x as (
         update com_votes v set counted = false from d
          where d.k > 1 and v.target_kind = d.target_kind and v.target_id = d.target_id and v.user_id = d.user_id and v.counted
         returning v.target_kind, v.target_id, v.user_id, v.v)
  select array_agg(x.target_kind), array_agg(x.target_id), array_agg(x.user_id), array_agg(x.v) into vk, vi, vu, vv from x;
  -- Sus puntos, en la persona del autor (en orden de autor: los candados pts:<cuenta>), y la primera recomendación que abrieron.
  for r in select z.k, z.i, z.u, case z.k when 'post' then (select p.author_user_id from com_posts p where p.id = z.i) else (select c.author_user_id from com_comments c where c.id = z.i) end as autor
             from unnest(vk, vi, vu, vv) z (k, i, u, v) where z.v = 1 order by 4, 1, 2, 3 loop
    perform pts_revertir_persona(r.autor, 'com_vote', r.k || ':' || r.i || ':' || r.u::text, 'voto');
    xk := xk || r.k; xi := xi || r.i; xu := xu || r.u;
  end loop;
  perform pts_primera_rec_revisar(xk, xi, xu);
  -- (2d) «Útil»: las reseñas de un tercero que marcaron sus fusionadas (por review_helpful_user_id_purga_idx), con una marca por persona. Las de la persona
  -- las recalcula lib/datos/fusionar.ts (sin las marcas de la persona: 0244–0254) y lo dice en su resultado.
  update reviews w set helpful_count = reviews_utiles(w.id)
   where w.id in (select h.review_id from review_helpful h where h.user_id = any (otras)) and not (w.user_id = any (cu)) and w.helpful_count <> reviews_utiles(w.id);
end $$;

-- Corre en la MISMA sentencia que cierra la cuenta (fusionar: «update users set status = 'merged', merged_into = …»), con la app nueva y con la anterior.
create or replace function users_fusionada_una_vez() returns trigger language plpgsql as $$
begin
  perform persona_una_vez(cuenta_que_queda(new.merged_into));
  return null;
end $$;
drop trigger if exists users_fusionada_una_vez on users;
create trigger users_fusionada_una_vez after update of merged_into on users for each row
  when (old.merged_into is null and new.merged_into is not null) execute function users_fusionada_una_vez();

-- Las personas que ya tenían cuentas juntadas (solo el sandbox): una vez, por users_fusionadas_idx. Revisión de Fable (M5) · Corre DENTRO de la transacción
-- de la migración, con follows y users tomadas (el «add column» y los disparadores) hasta el commit: vale porque la base donde corre está casi vacía (el
-- sandbox; producción, vacía hasta la fase 9). En una base grande con muchas personas juntadas, el relleno va en una migración aparte, por tandas.
do $$
declare z uuid;
begin
  for z in select distinct cuenta_que_queda(u.id) from users u where u.merged_into is not null order by 1 loop
    perform persona_una_vez(z);
  end loop;
end $$;

commit;
