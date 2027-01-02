-- 1520 · 1 ene 2027 · Comida (docs/diseno/plan/comida-parte-4.md, regla O1). Quién ve los datos de quien recibe un pedido de otra persona, dicho en la base.
--   · La tabla: quien pidió (sus filas) y el sistema (barrido, purga, unir cuentas, exportar).
--   · El negocio: por recibe_de_negocio, y solo la persona que entró y que hoy atiende los pedidos de ese negocio. El teléfono, mientras vería el del cliente (la regla de lib/ve-telefono.ts, letra por letra).
--   · Quien lo lleva: por recibe_de_reparto (1502), sin cambios.
--   · El equipo de To'Latino: si es para otra persona (recibe_hay) y cuántos (recibe_cuantos).
-- compatible: con comida.otra_persona apagado en todas las ciudades la tabla está vacía; la app anterior leería «ninguno».
-- Vuelta atrás: el código de antes y la política de la 1502. Nada de datos cambia. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function recibe_de_negocio(p_negocio text, p_user uuid, p_numeros text[]) returns table (operation_id bigint, nombre text, telefono text, nota text)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.operation_id, r.nombre, case when coalesce(not (o.status = 'cancelled' and o.details ? 'emer') and (not (o.status = 'done' and coalesce(o.status_detail, '') = 'noshow' and o.details ? 'emer')) and ((o.status = 'confirmed' and (o.status_detail is not null or coalesce(o.scheduled_at, o.confirmed_at) + make_interval(mins => coalesce(o.duration_min, 0)) > now() - make_interval(hours => cfg_int('tel_negocio_h')))) or (o.status = 'done' and o.done_at > now() - make_interval(hours => cfg_int('tel_negocio_h'))) or (o.status = 'cancelled' and o.confirmed_at is not null and o.cancelled_at > now() - make_interval(hours => cfg_int('tel_negocio_h'))) or ((o.status in ('confirmed', 'done') or o.confirmed_at is not null) and (exists (select 1 from help_requests hr where hr.operation_id = o.id and (hr.status in ('open', 'escalated') or (hr.status = 'answered' and hr.reply_at > now() - make_interval(hours => cfg_int('tel_negocio_h'))))) or exists (select 1 from disputes di where di.operation_id = o.id and di.status in ('needs_response', 'under_review'))))), false) then r.telefono end, r.nota
    from operation_recibe r join operations o on o.id = r.operation_id
   where o.business_id = p_negocio and o.number = any (p_numeros) and p_user = acceso_usuario() and atiende_pedidos(o.business_id, p_user) $$;
revoke execute on function recibe_de_negocio(text, uuid, text[]) from public;
grant execute on function recibe_de_negocio(text, uuid, text[]) to tolatino_app;

create or replace function recibe_hay(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select acceso_ve_todo() and exists (select 1 from operation_recibe r where r.operation_id = p_op) $$;
revoke execute on function recibe_hay(bigint) from public;
grant execute on function recibe_hay(bigint) to tolatino_app;

create or replace function recibe_cuantos(p_negocio text) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from operation_recibe r join operations o on o.id = r.operation_id
   where acceso_ve_todo() and r.business_id = p_negocio and o.kind = 'order' and o.sent_at > now() - interval '30 days' $$;
revoke execute on function recibe_cuantos(text) from public;
grant execute on function recibe_cuantos(text) to tolatino_app;

drop policy if exists acceso on operation_recibe;
create policy acceso on operation_recibe to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false));

select tolatino_privilegios();
commit;
