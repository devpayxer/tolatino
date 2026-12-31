-- 1475 · 31 dic · S-157 · De quién es un cobro y a quién se le deja un aviso.
-- compatible: dos funciones nuevas, una que cambia sin cambiar lo que recibe ni lo que devuelve, y un disparador; el código de antes sigue andando. Repetible.
-- Vuelta atrás: el código de antes, `drop trigger notifications_a_quien_esta on notifications` y volver a crear operacion_de_dueno_anterior como en la 1147.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) Son dos preguntas, y cada sitio hace la suya.
-- ¿De quién es? Quien juntó sus dos cuentas de To'Latino es la misma persona, como en negocio_dueno_al. De una cuenta de cobro de la que no consta el dueño, o si el negocio no tiene, es de otra.
create or replace function cuenta_de_otra_persona(p_negocio text, p_cuenta text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from stripe_accounts_past p join businesses b on b.id = p.business_id where p.business_id = p_negocio and p.stripe_account_id = p_cuenta and p.restored_at is null
                    and (cuenta_que_queda(p.owner_user_id) = cuenta_que_queda(b.owner_user_id)) is not true)
$$;
create or replace function operacion_de_dueno_anterior(p_negocio text, p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when x.cta is not null then cuenta_de_otra_persona(p_negocio, x.cta)
              else coalesce(negocio_dueno_al(p_negocio, x.at) <> (select cuenta_que_queda(b.owner_user_id) from businesses b where b.id = p_negocio), false) end
    from (select operacion_cuenta_cobro(o.id) as cta, o.sent_at as at from operations o where o.id = p_op and o.business_id = p_negocio) x
$$;
-- ¿A qué banco llega? Lo cobrado con una cuenta guardada llega al banco de esa cuenta, aunque sea de la misma persona: cuenta_de_dueno_anterior (1144) sigue igual, y esta es la suya por operación.
-- La semana de Cobros (cobros, viajes, DoorDash y lo que se arrastra) y la propina de después usan solo estas dos.
create or replace function operacion_de_banco_anterior(p_negocio text, p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when x.cta is not null then cuenta_de_dueno_anterior(p_negocio, x.cta)
              else coalesce(negocio_dueno_al(p_negocio, x.at) <> (select cuenta_que_queda(b.owner_user_id) from businesses b where b.id = p_negocio), false) end
    from (select operacion_cuenta_cobro(o.id) as cta, o.sent_at as at from operations o where o.id = p_op and o.business_id = p_negocio) x
$$;
revoke execute on function cuenta_de_otra_persona(text, text), operacion_de_dueno_anterior(text, bigint), operacion_de_banco_anterior(text, bigint) from public;
grant execute on function cuenta_de_otra_persona(text, text), operacion_de_dueno_anterior(text, bigint), operacion_de_banco_anterior(text, bigint) to tolatino_app;

-- (2) Un aviso es para una persona con su cuenta: lo decide la tabla, para todo el que escribe en ella. La fila de la persona se toma como la toma la llave foránea: si su cuenta se está borrando, espera y vuelve a mirar.
create or replace function notifications_a_quien_esta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform 1 from users u where u.id = new.user_id and u.status <> 'deleted' and u.purged_at is null for key share;
  if not found then return null; end if;
  return new;
end $$;
revoke execute on function notifications_a_quien_esta() from public;
drop trigger if exists notifications_a_quien_esta on notifications;
create trigger notifications_a_quien_esta before insert on notifications for each row execute function notifications_a_quien_esta();

select tolatino_privilegios();
commit;
