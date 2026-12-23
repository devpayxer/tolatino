-- 0787 · 23 dic · Carril PAÍS, paquete E (decisión DI; docs/diseno/plan/interruptores-por-estado.md; dinero y permisos). Las formas de vender que necesitan abogado se abren o se
-- cierran por estado y por ciudad. Cerrar detiene lo NUEVO; lo que está en curso termina.
--   · formas_por_lugar: una fila por forma y lugar (el estado entero, o una ciudad suya). Manda la de la ciudad, solo si el negocio está en el estado de esa ciudad; si no, la de su
--     estado; sin ninguna, CERRADA (DG: un estado nuevo no abre nada solo).
--   · forma_abierta(forma, negocio): la regla, para enseñar. forma_exigir(forma, negocio): la misma, para la puerta: dentro de su transacción y antes de retener dinero. Toma el candado
--     compartido de esa forma en ese estado; escribir una fila toma el exclusivo (disparador formas_por_lugar_candado), así nada nace después de cerrar.
-- Las cinco nacen abiertas en PA, donde ya se venden: hoy no cambia nada.
--
-- compatible: tabla y funciones nuevas; la app anterior no las lee.
-- Vuelta atrás: la app anterior no pregunta; la tabla puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create table if not exists formas_por_lugar (
  id         bigint generated always as identity primary key,
  forma      text not null check (forma in ('renta_deposito', 'auto_financiamiento', 'mesa_deposito', 'cita_video', 'apartado_abonos')),
  state      text not null check (state ~ '^[A-Z]{2}$'),
  city_id    text references cities (id),
  abierta    boolean not null,
  reason     text not null check (char_length(reason) between 3 and 300),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
create unique index if not exists formas_por_lugar_una on formas_por_lugar (forma, state, coalesce(city_id, ''));

insert into formas_por_lugar (forma, state, abierta, reason)
select f, 'PA', true, 'Como estaba antes de los interruptores por estado (DI)'
  from unnest(array['renta_deposito', 'auto_financiamiento', 'mesa_deposito', 'cita_video', 'apartado_abonos']) f
on conflict do nothing;

create or replace function forma_abierta(p_forma text, p_business text) returns boolean language sql stable as $$
  select coalesce((select f.abierta
      from businesses b join cities c on c.id = b.city_id
      join formas_por_lugar f on f.forma = p_forma and f.state = coalesce(b.state, c.state) and (f.city_id is null or (f.city_id = b.city_id and c.state = f.state))
     where b.id = p_business
     order by (f.city_id is not null) desc limit 1), false)
$$;

create or replace function forma_exigir(p_forma text, p_business text) returns boolean language plpgsql volatile as $$
begin
  perform pg_advisory_xact_lock_shared(hashtext('forma:' || p_forma || ':' || coalesce(estado_negocio(p_business), '')));
  return forma_abierta(p_forma, p_business); -- otra sentencia: lee lo que quedó después del candado
end $$;

-- Escribir una fila toma el candado exclusivo de esa forma en ese estado: espera a quien ya pasó la puerta y nadie más pasa hasta que el cambio quede. El lugar de una fila no cambia.
create or replace function formas_por_lugar_candado() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and (new.forma, new.state, new.city_id) is distinct from (old.forma, old.state, old.city_id) then
    raise exception 'el lugar de una forma no se cambia: se agrega otra fila' using errcode = '23514';
  end if;
  if new.city_id is not null and not exists (select 1 from cities where id = new.city_id and state = new.state) then
    raise exception 'esa ciudad no es de ese estado' using errcode = '23514';
  end if;
  perform pg_advisory_xact_lock(hashtext('forma:' || new.forma || ':' || new.state));
  return new;
end $$;
drop trigger if exists formas_por_lugar_candado on formas_por_lugar;
create trigger formas_por_lugar_candado before insert or update on formas_por_lugar for each row execute function formas_por_lugar_candado();

-- Los filtros de un negocio que nombran una forma (businesses.filter_values) no cambian al cerrarla: se enseñan sin ella. Solo pregunta la regla si trae alguno.
create or replace function filtros_a_la_vista(p_business text, p_cat text, p_fv text[]) returns text[] language sql stable as $$
  select case
    when p_cat = 'NEG-TIENDA' and p_fv && array['layaway'] and not forma_abierta('apartado_abonos', p_business) then array_remove(p_fv, 'layaway')
    when p_cat = 'NEG-SALUD' and p_fv && array['tele'] and not forma_abierta('cita_video', p_business) then array_remove(p_fv, 'tele')
    when p_cat = 'NEG-DEALER' and p_fv && array['itin', 'sincredito', 'enganche', 'reporta'] and not forma_abierta('auto_financiamiento', p_business)
      then array(select x from unnest(p_fv) with ordinality u(x, i) where x <> all (array['itin', 'sincredito', 'enganche', 'reporta']) order by i)
    else p_fv end
$$;

grant execute on function forma_abierta(text, text), forma_exigir(text, text), filtros_a_la_vista(text, text, text[]) to tolatino_app;

select tolatino_privilegios();
revoke delete, truncate on formas_por_lugar from tolatino_app;

commit;
