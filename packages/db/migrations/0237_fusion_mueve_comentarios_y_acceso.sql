-- 0237 · La fusión de cuentas mueve lo que el mapa dice que mueve, también los comentarios de la Comunidad y la lista de acceso anticipado (28 nov,
-- LAUNCH 9b «La fusión de cuentas falla entera si la cuenta comentó en la Comunidad»). lib/datos/fusionar.ts mueve cada fila «mover» del mapa de datos
-- con «update … set <columna> = <la cuenta que queda> where <columna> = <la fusionada>». Dos disparadores no dejaban cambiar a la persona de una fila
-- y la fusión de cualquier cuenta con una de esas filas lanzaba y se deshacía ENTERA:
--   com_comments_forma (0098)   «un comentario no cambia de publicación, de hilo ni de autor» (com_comments.author_user_id → mover). Medido con la
--                               carga: todos los vecinos comentaron y ninguna fusión pasaba.
--   early_access_reglas (0138)  «la lista no cambia de persona ni de fecha» (early_access.user_id → mover). No estaba en LAUNCH: lo encontró la
--                               prueba fila por fila de las 29 filas «mover» contra la base de pruebas (las otras 27 pasan; el encargo anterior la
--                               probó con una cuenta sin lista de acceso).
-- Decisión (la más fiel a lo documentado y reversible; en REVISION para el fundador): la fusión SÍ los mueve, como ya mueve las publicaciones: es la
-- misma persona y lo suyo pasa a la cuenta que queda. Los dos disparadores siguen sin dejar que la fila cambie de persona, con UNA excepción: dentro de
-- la transacción de la fusión, que pone tl.fusion = '<cuenta fusionada>><cuenta que queda>' con set_config(…, true) (solo lib/datos/fusionar.ts;
-- guardián fusionMueveLoQueDice), y solo de ESA cuenta a ESA otra (fusion_en_curso). Fuera de una fusión (sin la variable o con la de otro par) el
-- cambio sigue rechazado con el mismo mensaje; con la variable, lo demás que ya no cambiaba (la publicación, la raíz y a quién responde un comentario;
-- la fecha y el número de fundador de la lista) tampoco. La variable dura lo que la transacción y fusionar la apaga al terminar de mover.
-- La insignia Fundadores (users.founder, early_access_insignia) se ponía al tener número de fundador; ahora también cuando la lista, con su número,
-- pasa a la otra cuenta (el disparador mira también user_id): la cuenta que queda la recibe, como recibe la lista.
-- compatible: com_comments_forma y early_access_reglas con la misma firma y, sin tl.fusion (la app anterior nunca la pone), exactamente el mismo
-- resultado y el mismo mensaje que antes; fusion_en_curso es nueva; early_access_insignia también corre al cambiar user_id, que la app anterior nunca
-- cambia (su disparador lo impedía). Su fusión seguía fallando como antes con quien comentó o se anotó en la lista.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ¿Esta transacción está fusionando la cuenta «de» en la cuenta «a»? Solo lib/datos/fusionar.ts pone tl.fusion (local a su transacción). Nunca nula.
create or replace function fusion_en_curso(de uuid, a uuid) returns boolean language sql stable as $$
  select coalesce(coalesce(current_setting('tl.fusion', true), '') = de::text || '>' || a::text, false)
$$;

create or replace function com_comments_forma() returns trigger language plpgsql as $$
declare r record;
begin
  if tg_op = 'UPDATE' then
    if (new.post_id, new.parent_id, new.reply_to_id) is distinct from (old.post_id, old.parent_id, old.reply_to_id) then
      raise exception 'un comentario no cambia de publicación, de hilo ni de autor';
    end if;
    -- El autor cambia solo dentro de la fusión de ESA cuenta en ESA otra (lib/datos/fusionar.ts).
    if new.author_user_id is distinct from old.author_user_id and not fusion_en_curso(old.author_user_id, new.author_user_id) then
      raise exception 'un comentario no cambia de publicación, de hilo ni de autor';
    end if;
    return new;
  end if;
  if new.parent_id is not null then
    select c.post_id, c.parent_id into r from com_comments c where c.id = new.parent_id;
    if r.post_id is distinct from new.post_id or r.parent_id is not null then raise exception 'se responde a un comentario raíz de la misma publicación'; end if;
  end if;
  if new.reply_to_id is not null then
    if new.parent_id is null then raise exception 'reply_to_id va con parent_id'; end if;
    if not exists (select 1 from com_comments c where c.id = new.reply_to_id and c.post_id = new.post_id and (c.id = new.parent_id or c.parent_id = new.parent_id)) then
      raise exception 'se contesta a alguien del mismo hilo';
    end if;
  end if;
  return new;
end $$;

create or replace function early_access_reglas() returns trigger language plpgsql as $$
declare n integer;
begin
  -- Solo la purga de una cuenta borrada a los 30 días (lib/datos/purgar.ts, tl.purga = 'si') saca la fila (mapa de datos: early_access.user_id → borrar).
  if tg_op = 'DELETE' then
    if coalesce(current_setting('tl.purga', true), '') = 'si' then return old; end if;
    raise exception 'la lista no se borra: se quita (removed_at)';
  end if;
  if tg_op = 'UPDATE' then
    -- La persona cambia solo dentro de la fusión de ESA cuenta en ESA otra (lib/datos/fusionar.ts; mapa: early_access.user_id → mover).
    if (new.user_id <> old.user_id and not fusion_en_curso(old.user_id, new.user_id)) or new.created_at <> old.created_at then raise exception 'la lista no cambia de persona ni de fecha'; end if;
    if new.founder_vecino_n is distinct from old.founder_vecino_n and old.founder_vecino_n is not null then raise exception 'el número de fundador no cambia'; end if;
    if new.founder_negocio_n is distinct from old.founder_negocio_n and old.founder_negocio_n is not null then raise exception 'el número de fundador no cambia'; end if;
    new.updated_at := now();
  else
    new.founder_vecino_n := null; new.founder_negocio_n := null; -- los pone la base, nunca quien inserta
  end if;
  if new.city_id is not null and new.removed_at is null then
    perform pg_advisory_xact_lock(hashtextextended('fundadores:' || new.city_id, 0));
    if new.founder_vecino_n is null and (tg_op = 'INSERT' or old.city_id is distinct from new.city_id or old.founder_vecino_n is null) then
      select count(*) into n from early_access e where e.city_id = new.city_id and e.founder_vecino_n is not null;
      if n < cfg_int('fundadores_vecinos') then new.founder_vecino_n := n + 1; end if;
    end if;
    if new.has_business and new.founder_negocio_n is null then
      select count(*) into n from early_access e where e.city_id = new.city_id and e.founder_negocio_n is not null;
      if n < cfg_int('fundadores_negocios') then new.founder_negocio_n := n + 1; end if;
    end if;
  end if;
  return new;
end $$;

-- La insignia también cuando la lista (con su número de fundador) pasa a la otra cuenta en la fusión. La función no cambia.
drop trigger if exists early_access_insignia on early_access;
create trigger early_access_insignia after insert or update of founder_vecino_n, user_id on early_access for each row execute function early_access_insignia();

commit;
