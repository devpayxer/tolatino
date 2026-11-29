-- 0242 · Nadie reseña su propio negocio (LAUNCH 9b «El dueño y su equipo no reseñan su propio negocio», 29 nov). Como en Yelp y Google: quien es dueño
-- del negocio (businesses.owner_user_id) o miembro ACTIVO de su equipo (business_members, status 'active': dueño, equipo o silla) no escribe una reseña
-- de ese negocio. Lo primero lo dice el servidor (lib/resenas.ts › guardarResena: «No puedes reseñar tu propio negocio.»); esto es el respaldo de la base.
--   (1) Disparador before insert en reviews: rechaza la fila si el autor es del negocio de la reseña. Solo al INSERTAR: una reseña escrita antes de que
--       la persona entrara al equipo se queda donde está (nada se borra, y editarla no vuelve a mirar). La fusión de cuentas mueve reseñas con UPDATE,
--       no con insert, y ya deja fuera las de un negocio de la cuenta que queda: este disparador no la toca.
--   (2) Reseñas que ya existían de alguien del negocio sobre su propio negocio: no se tocan (ni se ocultan ni se borran); solo se impide la nueva.
-- Idempotente (create or replace + drop trigger if exists); nada se borra.
-- compatible: la app anterior no sabe de la regla y deja intentar la reseña al dueño o al equipo; ese insert ahora falla con «resena_propia: …» y su
--   guardarResena lo devuelve como un error de la pantalla (la persona no puede reseñar su negocio, que es justo lo que se quiere); todo lo demás
--   (vecinos, lectura, edición de reseñas ya escritas, fusión por UPDATE) sigue igual, y la columna y las tablas no cambian.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function reviews_no_del_propio() returns trigger language plpgsql as $$
begin
  if exists (select 1 from businesses b where b.id = new.business_id and b.owner_user_id = new.user_id)
     or exists (select 1 from business_members m where m.business_id = new.business_id and m.user_id = new.user_id and m.status = 'active') then
    raise exception 'resena_propia: quien es dueño o del equipo de un negocio no escribe una reseña de ese negocio';
  end if;
  return new;
end $$;
drop trigger if exists reviews_no_del_propio on reviews;
create trigger reviews_no_del_propio before insert on reviews for each row execute function reviews_no_del_propio();

commit;
