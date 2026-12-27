-- 0780 · 23 dic · Carril PAÍS (docs/diseno/plan/todo-el-pais.md §2 y §4) · De quién es la hora, dicho una vez en la base.
--   · zona_ciudad(ciudad), zona_negocio(negocio), zona_persona(persona): la zona horaria de la cosa. Sin ciudad, la de la casa (America/New_York), nunca nula.
--   Al lado de hoy_en_ciudad y fecha_en_ciudad (0272), que siguen igual. Una consulta de muchas filas une cities y no llama a la función por fila.
--   La misma regla en la app: apps/web/lib/zona.ts.
--
-- compatible: tres funciones nuevas que la app anterior no llama. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function zona_ciudad(p_city text) returns text language sql stable as $$
  select coalesce((select c.timezone from cities c where c.id = p_city), 'America/New_York')
$$;
create or replace function zona_negocio(p_biz text) returns text language sql stable as $$
  select coalesce((select c.timezone from businesses b join cities c on c.id = b.city_id where b.id = p_biz), 'America/New_York')
$$;
create or replace function zona_persona(p_user uuid) returns text language sql stable as $$
  select coalesce((select c.timezone from users u join cities c on c.id = u.home_city_id where u.id = p_user), 'America/New_York')
$$;

select tolatino_privilegios();
commit;
