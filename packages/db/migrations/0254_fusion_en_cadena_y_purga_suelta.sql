-- 0254 · Fusión 0246: lo que quedaba de la tercera revisión de Fable (29 nov, LAUNCH 9b «Fusión 0246: lo que queda de la tercera revisión de Fable»).
-- D = la cuenta que se va (status 'merged', merged_into = H); H = la que queda. En cadena: E se había fusionado antes en D (y G en H). La persona es
-- toda la cadena: cuenta_que_queda(x) (0246) da la cuenta en que terminó x; dos cuentas son de la misma persona si terminan en la misma.
--   (1, M5) La purga de las fusionadas que la app anterior dejó sin purgar. Desde la 0244 la purga de una cuenta (lib/datos/purgar.ts › purgarCuenta)
--       purga también sus fusionadas, en la misma transacción. La app de antes no: si purga una cuenta durante el despliegue (o después de una vuelta
--       atrás), le pone su marca (purged_at, 0238) sin purgar sus fusionadas, y el barrido de la purga ya no la vuelve a leer. Aquí:
--       users.root_purged_at  cuándo se purgó la cuenta en que terminó esta fusionada, mientras esta sigue sin purgar. La pone SOLO la base:
--                             users_purgada_fusionadas, al pasar purged_at de nulo a una fecha en una cuenta que no es fusionada (la raíz), en la misma
--                             transacción que la marca (la de la purga o la de marcarPurgadas): sus fusionadas en cadena sin purgar la reciben. Con la app
--                             nueva no hay ninguna (purgarCuenta purga primero las fusionadas y solo después pone la marca de la raíz). Solo corre en
--                             ese paso (after update OF purged_at, con su «when»): medido con 1 M de cuentas, una tanda de 1 000 marcas (la de
--                             marcarPurgadas) en cuentas sin fusionadas pasa de 66–78 ms a 92–107 ms (tres corridas); con una fusionada cada una, 223–268 ms.
--       users_fusionada_sin_purgar_idx  solo esas (root_purged_at puesta y purged_at nula: casi siempre ninguna fila), en el orden del barrido nuevo
--                             (purgarFusionadasSueltas, dentro del barrido de la purga): las encuentra sin leer users y las purga como la purga normal.
--                             Una fusionada sale del índice al quedar purgada.
--       Y las de antes de esta migración (las que la app anterior ya dejó así en el sandbox): se señalan aquí, una vez, por users_fusionadas_idx (solo las
--       fusionadas) y cuenta_que_queda de cada una.
--   (2) com_votes_antes: (a) al votar (insert), «lo propio no se vota» mira a toda la persona: la cuenta que queda no vota lo que se quedó en su
--       fusionada (antes solo la misma cuenta: quitar el voto neutralizado por la fusión y volver a ponerlo lo hacía contar otra vez). (b) Un voto deja
--       de contar (counted = false; nunca al revés) cuando quien votó y la autora de lo votado son de la misma persona, o de las dos personas que se
--       están fusionando (fusion_en_curso entre las cuentas en que terminó cada una). Antes solo entre D y H: en cadena, lo de E a lo de H y lo de H a lo
--       de E no dejaba de contar. Fuera de eso, como siempre: cambiar el voto no cambia si cuenta (new.counted := old.counted). La app no escribe
--       com_votes salvo con com_votar (guardián votoUnico): solo com_votos_fusion y com_votos_fusion_vuelta ponen counted = false, y lanzan fuera de su
--       fusión.
--   (3) com_votos_fusion(de, a) y com_votos_fusion_vuelta(de, a): toda la persona, en cadena. Los votos de cualquier cuenta de las dos personas (de y sus
--       fusionadas, a y las suyas) a lo de a y sus fusionadas (com_votos_fusion) o a lo de de y sus fusionadas que se quedó en ellas
--       (com_votos_fusion_vuelta) dejan de contar, y sus puntos se revierten UNA vez en la cuenta de la persona que los recibió (pts_revertir en cada
--       cuenta de la persona: solo revierte el último asiento positivo de ese voto, así que donde no lo hay o ya se revirtió no resta nada). Incluye lo
--       que pasó en ESTA fusión: la publicación de D que G (fusionada en H) votó pasa a H y ese voto deja de contar. Antes: solo de D a lo de H y de H a lo
--       de D. Por com_votes_persona_idx (user_id = any (las cuentas de la persona)) y la llave de cada publicación o comentario.
-- (El «útil» de toda la cadena lo recalcula lib/datos/fusionar.ts con reviews_utiles, que ya cuenta sin las marcas de la persona: 0246.)
-- Lo que esperan las lecturas y las escrituras: el «add column» (nula, sin valor por omisión: solo el catálogo) toma ACCESS EXCLUSIVE sobre users hasta el
-- commit, así que nada lee ni escribe users mientras se construye el índice (lee la tabla entera una vez) y corre el relleno (por users_fusionadas_idx:
-- solo las fusionadas). Medido dos veces, en una transacción deshecha, sobre una copia de la base local de pruebas con 1 000 438 cuentas (10 000
-- fusionadas, 1 000 de sus raíces purgadas sin purgar la fusionada): add column 2,6 / 2,6 ms, índice 175 / 126 ms, función y disparador ~2 ms, relleno
-- 224 / 181 ms (1 000 señaladas; por users_fusionadas_idx y la llave); la transacción entera ~0,4 / ~0,3 s, el candado todo ese tiempo. users es chica donde
-- corre esta migración (el sandbox: ~7 000 cuentas; producción, vacía hasta la fase 9); con users grande, el índice va por la vía concurrently de 9o (LAUNCH
-- «Índices sobre tablas grandes en producción»). Las funciones, un instante cada una. Con el tope de migracionConTope: si users está ocupada al pedir su
-- candado, falla en 5 s sin aplicar nada y migrar.sh reintenta.
-- compatible: la columna es nula y nueva (la app anterior no la nombra en sus insert ni en sus update de users); el índice es nuevo, no único y sin
-- condición que valide algo; el disparador solo escribe esa columna nueva en OTRAS filas (las fusionadas) y no cambia nada de lo que la app anterior lee.
-- com_votes_antes, com_votos_fusion y com_votos_fusion_vuelta con la misma firma: la fusión de la app anterior llama a las dos funciones igual y ahora
-- deja de contar también lo de la cadena (más correcto, el mismo resultado de su lado); su votar() ya rechaza lo propio de la misma cuenta y, si alguien
-- vota lo de su otra cuenta con la app anterior, la base lo rechaza con 'lo propio no se vota' (sale como un error en vez de su mensaje, solo durante el
-- despliegue).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) La marca de la fusionada sin purgar de una cuenta ya purgada, su índice y quien la pone.
alter table users add column if not exists root_purged_at timestamptz;
create index if not exists users_fusionada_sin_purgar_idx on users (root_purged_at, id) where root_purged_at is not null and purged_at is null;

create or replace function users_purgada_fusionadas() returns trigger language plpgsql as $$
begin
  -- Las fusionadas en cadena de la cuenta que acaba de quedar purgada (por users_fusionadas_idx, un nivel a la vez) que siguen sin purgar.
  update users x set root_purged_at = new.purged_at
   where x.id = any (array(select f.id from fusionadas_en(new.id) f)) and x.purged_at is null and x.root_purged_at is null;
  return null;
end $$;
drop trigger if exists users_purgada_fusionadas on users;
create trigger users_purgada_fusionadas after update of purged_at on users for each row
  when (old.purged_at is null and new.purged_at is not null and new.merged_into is null) execute function users_purgada_fusionadas();

-- Las que ya estaban así (la raíz purgada y la fusionada no): una vez, solo las fusionadas (users_fusionadas_idx).
update users x set root_purged_at = r.purged_at
  from users r
 where x.merged_into is not null and x.purged_at is null and x.root_purged_at is null
   and r.id = cuenta_que_queda(x.id) and r.merged_into is null and r.purged_at is not null;

-- (2) El voto: «lo propio no se vota» con toda la persona, y deja de contar dentro de la persona o entre las dos que se fusionan.
create or replace function com_votes_antes() returns trigger language plpgsql as $$
declare autor uuid; existe boolean; rv uuid; ra uuid;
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
    -- Dos cuentas del mismo dispositivo votando lo mismo a la vez: una sola cuenta (candado por destino y dispositivo).
    perform pg_advisory_xact_lock(hashtextextended('com_voto:' || new.target_kind || ':' || new.target_id || ':' || new.device::text, 0));
    new.counted := not exists (select 1 from com_votes o where o.target_kind = new.target_kind and o.target_id = new.target_id and o.device = new.device and o.user_id <> new.user_id);
  end if;
  return new;
end $$;

-- (3) Lo que hace la fusión con los votos de toda la persona. com_votos_fusion: a lo de la que queda (a) y sus fusionadas, incluido lo que pasó a ella en
-- esta fusión; com_votos_fusion_vuelta: a lo de la que se va (de) y sus fusionadas que se quedó en ellas. Los puntos, en la cuenta que los recibió.
create or replace function com_votos_fusion(de uuid, a uuid) returns table (n integer, p integer) language plpgsql as $$
declare lado uuid[]; persona uuid[];
begin
  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion: solo dentro de la fusión de esa cuenta a esa otra'; end if;
  lado := array(select a union all select f.id from fusionadas_en(a) f);
  persona := array(select de union all select f.id from fusionadas_en(de) f) || lado;
  persona := array(select z from unnest(persona) z order by 1); -- revisión de Fable (M2): los candados pts:<cuenta> en orden de id, como pts_revertir_objetivo
  return query
    with x as (
      update com_votes v set counted = false
       where v.user_id = any (persona) and v.counted
         and case v.target_kind when 'post' then exists (select 1 from com_posts cp where cp.id = v.target_id and cp.author_user_id = any (lado))
                                else exists (select 1 from com_comments ck where ck.id = v.target_id and ck.author_user_id = any (lado)) end
      returning v.target_kind, v.target_id, v.user_id, v.v)
    select count(*)::integer, coalesce(sum(case when x.v = 1 then (select coalesce(sum(pts_revertir(z.id, 'com_vote', x.target_kind || ':' || x.target_id || ':' || x.user_id::text, 'voto')), 0) from unnest(persona) z (id)) else 0 end), 0)::integer from x;
end $$;

create or replace function com_votos_fusion_vuelta(de uuid, a uuid) returns table (n integer, p integer) language plpgsql as $$
declare lado uuid[]; persona uuid[];
begin
  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion_vuelta: solo dentro de la fusión de esa cuenta a esa otra'; end if;
  lado := array(select de union all select f.id from fusionadas_en(de) f);
  persona := lado || array(select a union all select f.id from fusionadas_en(a) f);
  persona := array(select z from unnest(persona) z order by 1); -- revisión de Fable (M2): los candados pts:<cuenta> en orden de id, como pts_revertir_objetivo
  return query
    with x as (
      update com_votes v set counted = false
       where v.user_id = any (persona) and v.counted
         and case v.target_kind when 'post' then exists (select 1 from com_posts cp where cp.id = v.target_id and cp.author_user_id = any (lado))
                                else exists (select 1 from com_comments ck where ck.id = v.target_id and ck.author_user_id = any (lado)) end
      returning v.target_kind, v.target_id, v.user_id, v.v)
    select count(*)::integer, coalesce(sum(case when x.v = 1 then (select coalesce(sum(pts_revertir(z.id, 'com_vote', x.target_kind || ':' || x.target_id || ':' || x.user_id::text, 'voto')), 0) from unnest(persona) z (id)) else 0 end), 0)::integer from x;
end $$;

commit;
