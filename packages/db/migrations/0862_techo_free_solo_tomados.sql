-- 0862 · 24 dic · S-43 · El techo del plan Free cuenta lo que el negocio tomó.
--   Lo que se rechazó, y lo que venció o se canceló sin que el negocio lo aceptara, deja de contar para el mes. Una sola regla en la base, para pedidos, citas, visitas, eventos, inscripciones,
--   viajes y las demás: todas cuentan operations.free_quota_month y ninguna pantalla cambia. Lo aceptado sigue contando aunque después se cancele o
--   venza (una cita que nadie marcó).
-- compatible: la app anterior cuenta la misma columna; solo encuentra menos filas. Vuelta atrás: quitar el disparador. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
create or replace function operations_techo_free() returns trigger language plpgsql as $$
begin
  new.free_quota_month := null;
  return new;
end $$;
drop trigger if exists operations_techo_free on operations;
create trigger operations_techo_free before update of status on operations for each row
  when (new.free_quota_month is not null and (new.status = 'declined' or (new.status in ('expired', 'cancelled') and new.confirmed_at is null))) execute function operations_techo_free();
-- Lo de este mes que ya terminó así (por el índice parcial de free_quota_month; el margen de un día cubre las zonas horarias).
update operations set free_quota_month = null
 where free_quota_month >= to_char(now() - interval '1 day', 'YYYY-MM') and (status = 'declined' or (status in ('expired', 'cancelled') and confirmed_at is null));
select tolatino_privilegios();
commit;
