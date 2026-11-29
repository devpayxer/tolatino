-- 0256 · La misma persona en los demás sitios, y los puntos del tercero (29 nov, LAUNCH 9b «Fusión 0254: lo que queda», punto (1), y «Fusión 0254: lo
-- que dejó la revisión de Fable», M3). D = la cuenta que se va (status 'merged', merged_into = H); H = la que queda; en cadena, E se fusionó antes en D y
-- G en H. La persona es toda la cadena: dos cuentas son de la misma persona si cuenta_que_queda (0246) de las dos es la misma. Desde la 0254, votar y
-- reportar miran a toda la persona; aquí, lo demás que la base ya exigía con la MISMA cuenta pasa a exigirlo con la persona (la misma decisión: lo más
-- seguro; docs/REVISION.md):
--   (1) follows_antes: «nadie se sigue a sí mismo» tampoco a su otra cuenta (la que sigue y a quien sigue terminan en la misma cuenta). Corre al seguir y al
--       cambiar la persona o a quién sigue (la fusión, 0240). La app (lib/vecinos.ts › seguir) lo dice antes con su mensaje; la base, por si acaso.
--   (2) com_posts_mejor: «la mejor respuesta es de otra persona» también con su otra cuenta (el «Me sirvió» de H a un comentario de G que se quedó en G).
--       La app (lib/comunidad-hilo.ts › meSirvio) lo dice antes con su mensaje.
--   (3) com_autor_antes: lo mismo al cambiar el autor (solo la fusión): la publicación de D no pasa a H si su mejor respuesta o un voto son de la persona
--       de H (H o sus fusionadas de antes: G), y el comentario de D no pasa a H si es la mejor respuesta de una publicación de esa persona o si alguien de
--       ella lo votó. lib/datos/fusionar.ts (CON_LA_OTRA) los deja en la fusionada con la persona entera: sin eso, esa fusión fallaría entera. La persona
--       del autor nuevo se lee una vez por fila (cuenta_que_queda y fusionadas_en, por users_fusionadas_idx) y cada «existe» va por su llave
--       (com_votes_pkey con user_id = any; la llave de com_comments y de com_posts).
--   (3b) fusion_persona(a): las cuentas de la fusión en curso hacia «a» (tl.fusion), la que se va y la que queda, cada una con sus fusionadas de antes.
--       Solo dentro de esa fusión (si no, lanza). Las condiciones «queda» de CON_LA_OTRA la leen en una subconsulta que no mira la fila: una vez por
--       sentencia. Medido (una persona con 3 000 publicaciones y 3 000 comentarios, cada uno votado por otra persona, y 808 seguimientos: 6 808 filas
--       movidas, en una transacción deshecha; cuatro corridas alternadas con la máquina cargada por otras pruebas): la fusión de antes (0255) 2,65–3,20 s,
--       la de ahora 2,63–4,09 s (el mínimo, el mismo). Una primera versión que armaba la lista con sus_cuentas en cada fila (en CON_LA_OTRA y en
--       com_autor_antes) daba 5,3 s, y una com_autor_antes que unía users y miraba cuenta_que_queda de cada voto, 5,3–5,9 s: se descartaron.
--   (4) pts_revertir_persona(uid, rk, rid, porque): pts_revertir en cada cuenta de la persona de uid (la cuenta en que terminó y sus fusionadas, en cadena),
--       en orden de id (los candados pts:<cuenta> en el mismo orden que pts_revertir_objetivo y com_votos_fusion). M3: un tercero X vota la publicación
--       de D (el asiento queda en D), la fusión la pasa a H y X quita su voto: lib/puntos.ts › revertir revertía solo en H (el autor de ahora), no
--       encontraba el asiento y D conservaba los puntos. Ahora revierte en la cuenta que lo recibió, buscándolo por su referencia en toda la persona.
--       pts_revertir solo revierte el último asiento positivo de cada cadena (por cuenta), así que la referencia se revierte UNA vez: donde no hay
--       asiento, o ya se revirtió, no resta nada. Lo mismo al cambiar la mejor respuesta («Me sirvió») de un comentario que pasó a otra cuenta.
-- Lo que esperan las lecturas y las escrituras: solo «create or replace function» (un instante cada una; ningún candado de tabla).
-- compatible: follows_antes, com_posts_mejor y com_autor_antes con la misma firma y los mismos mensajes (fusion_persona y pts_revertir_persona son
-- nuevas); con la app anterior dan lo mismo salvo entre
-- cuentas de la misma persona: su «seguir» a la otra cuenta (no tiene camino en pantalla: el perfil de una cuenta fusionada no se ve) sale como «No
-- encontramos a este vecino» (su catch de 'nadie se sigue a sí mismo'), y su «Me sirvió» a un comentario de su otra cuenta, como un error sin su texto
-- (solo durante el despliegue). Su fusión mueve con CON_LA_OTRA de la cuenta que queda sola: entre dos personas que ya tenían cuentas fusionadas y se
-- relacionaban (G votó, reportó o respondió mejor algo de D), falla ENTERA, limpia, en vez de dejar la fila que la app no permite; se reintenta con la
-- app nueva. pts_revertir_persona es nueva: la app anterior sigue revirtiendo en el autor de ahora (M3 sigue solo en esa ventana).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) Seguir: ni a sí misma ni a su otra cuenta (la misma regla al seguir y al cambiar la persona o a quién sigue, 0240).
create or replace function follows_antes() returns trigger language plpgsql as $$
begin
  if new.target_kind = 'user' then
    if new.target_id = new.follower_user_id::text then raise exception 'nadie se sigue a sí mismo'; end if;
    -- 0256 · Su otra cuenta (la que To'Latino juntó con esta, en cadena) también es ella.
    if cuenta_que_queda(new.target_id::uuid) = cuenta_que_queda(new.follower_user_id) then raise exception 'nadie se sigue a sí mismo'; end if;
    if com_bloqueados(new.follower_user_id, new.target_id::uuid) then raise exception 'hay un bloqueo entre las dos personas'; end if;
  end if;
  return new;
end $$;

-- (2) La mejor respuesta («Me sirvió»): de otra persona, no de la misma cuenta ni de su otra cuenta (lo demás, igual que la 0098).
create or replace function com_posts_mejor() returns trigger language plpgsql as $$
declare r record;
begin
  if new.best_comment_id is not distinct from old.best_comment_id then return new; end if;
  if new.best_comment_id is null then
    new.solved_at := null;
    return new;
  end if;
  select c.post_id, c.parent_id, c.author_user_id, c.status into r from com_comments c where c.id = new.best_comment_id;
  if r.post_id is distinct from new.id or r.parent_id is not null or r.status <> 'visible' then raise exception 'la mejor respuesta es un comentario raíz visible de la misma publicación'; end if;
  -- 0256 · Con toda la persona: la cuenta en que termina quien la escribió y la de quien preguntó.
  if r.author_user_id is not distinct from new.author_user_id or cuenta_que_queda(r.author_user_id) = cuenta_que_queda(new.author_user_id) then raise exception 'la mejor respuesta es de otra persona'; end if;
  new.solved_at := coalesce(old.solved_at, new.solved_at, now());
  return new;
end $$;

-- (3) El autor nuevo (la fusión): lo que se exige al elegir la mejor respuesta y al votar, con toda su persona (0240: solo la misma cuenta). p = la
-- persona del autor nuevo: la cuenta en que termina (r) y sus fusionadas en cadena (fusionadas_en, por users_fusionadas_idx), leída una vez por fila; cada
-- «existe» busca por su llave con «= any (p)» (com_votes_pkey; la llave de com_comments y de com_posts).
create or replace function com_autor_antes() returns trigger language plpgsql as $$
declare r uuid := cuenta_que_queda(new.author_user_id); p uuid[];
begin
  p := array(select r union all select f.id from fusionadas_en(r) f);
  if tg_table_name = 'com_posts' then
    if exists (select 1 from com_comments k where k.id = new.best_comment_id and k.author_user_id = any (p)) then raise exception 'la mejor respuesta es de otra persona'; end if;
    if exists (select 1 from com_votes v where v.target_kind = 'post' and v.target_id = new.id and v.user_id = any (p)) then raise exception 'lo propio no se vota'; end if;
  else
    if exists (select 1 from com_posts pp where pp.id = new.post_id and pp.best_comment_id = new.id and pp.author_user_id = any (p)) then raise exception 'la mejor respuesta es de otra persona'; end if;
    if exists (select 1 from com_votes v where v.target_kind = 'comment' and v.target_id = new.id and v.user_id = any (p)) then raise exception 'lo propio no se vota'; end if;
  end if;
  return new;
end $$;

-- (3b) La persona entera de la fusión en curso hacia «a» (tl.fusion = '<de>><a>', 0237): las cuentas de la que se va y de la que queda, cada una con
-- sus fusionadas de antes (en cadena). Solo dentro de esa fusión (si no, lanza). La usan las condiciones «queda» de lib/datos/fusionar.ts (CON_LA_OTRA)
-- como «(select fusion_persona($2::uuid))»: una subconsulta que no mira la fila, que Postgres calcula UNA vez por sentencia (el plan: InitPlan).
create or replace function fusion_persona(a uuid) returns uuid[] language plpgsql stable as $$
declare f text := coalesce(current_setting('tl.fusion', true), '');
begin
  if a is null or split_part(f, '>', 2) is distinct from a::text or split_part(f, '>', 1) = '' then raise exception 'fusion_persona: solo dentro de la fusión de una cuenta en esa'; end if;
  return array(select z::uuid from unnest(sus_cuentas(split_part(f, '>', 1)::uuid) || sus_cuentas(a)) z);
end $$;

-- (4) Revertir lo de una referencia en la cuenta de la persona que lo recibió (M3): cada cuenta de la persona, en orden de id; pts_revertir solo
-- revierte el último asiento positivo de cada cadena, así que donde no lo hay no resta nada. Devuelve cuánto se restó (negativo o 0).
create or replace function pts_revertir_persona(uid uuid, rk text, rid text, porque text) returns integer language plpgsql as $$
declare z uuid; t int := 0;
begin
  if uid is null then return 0; end if;
  for z in select x::uuid from unnest(sus_cuentas(cuenta_que_queda(uid))) x order by 1 loop
    t := t + pts_revertir(z, rk, rid, porque);
  end loop;
  return t;
end $$;

commit;
