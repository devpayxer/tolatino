-- 0469 · Seguridad · S-03 (paso 2 de 2, «cerrar») · La base solo cree quién pide si lo firma el servidor.
-- SE SIRVE SOLO CUANDO EL SERVIDOR YA SIRVE LA APP QUE FIRMA (la subida de 0468: lib/acceso-db.ts pone «tolatino.acceso_firma»). Con una app que no
-- firma, esta base no le deja ver ni escribir ninguna fila delicada (cierra en falso).
-- (1) acceso_texto() devuelve «tolatino.acceso» solo si «tolatino.acceso_firma» es su HMAC-SHA256 con la llave de acceso_llave sobre
--     «<texto>|<pg_backend_pid()>|<now() en microsegundos>»: la firma vale para ESA transacción de ESA conexión (now() es la hora del begin). Si no casa
--     (sin firma, otra llave, otra transacción u otra conexión, texto cambiado, o la base sin llave) devuelve '' (nunca nulo) y todo lo que lee de ella
--     cierra en falso: acceso_ve_todo() falso, acceso_usuario()/acceso_negocio() nulos, acceso_exigir_* 42501, RLS sin filas. Las dos firmas se comparan
--     por su resumen (sha256 de cada lado). plpgsql security definer (lee la llave como su dueño), ruta fija, parallel restricted (un trabajador paralelo
--     tiene otro pid). El dueño (superusuario: migraciones, semilla) sigue pasando por acceso_es_dueno(), sin firma. Execute solo para tolatino_app.
-- (2) Las 18 políticas de las tablas delicadas (packages/db/rls.json: las de 0391, 0440, 0443, 0444, 0455, 0466 y 0467) envuelven quién pide en
--     «(select …)»: la verificación corre una vez por sentencia (un InitPlan), no por fila. Misma regla que antes para cada forma (persona, operación,
--     sistema, conversación, mensaje de la conversación, silla, negocio), con su comparación cerrada donde ya la tenía.
-- Costo: unos 6 µs por verificación (la lectura de 0391 costaba 1,5 µs por llamada y por fila).
-- compatible: con la app de la parte A (0468, ya firma en cada transacción) quien declara recibe la misma respuesta; misma firma de las funciones.
-- Vuelta atrás: la app de 0468 (firma igual) con la acceso_texto() de 0391 y la ruta de 0392, y las políticas de 0391/0440/0443/0444/0455/0466/0467.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function acceso_texto() returns text language plpgsql stable parallel restricted security definer set search_path = pg_catalog, pg_temp as $$
declare
  t text := coalesce(current_setting('tolatino.acceso', true), '');
  f text := coalesce(current_setting('tolatino.acceso_firma', true), '');
  k bytea;
begin
  if t = '' or f = '' then return ''; end if;
  select l.llave into k from public.acceso_llave l where l.id = 1;
  if k is null or public.digest(f, 'sha256') is distinct from public.digest(encode(public.hmac(convert_to(t || '|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), k, 'sha256'), 'hex'), 'sha256') then
    return '';
  end if;
  return t;
end $$;
revoke execute on function acceso_texto() from public;
grant execute on function acceso_texto() to tolatino_app;

drop policy if exists acceso on driver_documents;
create policy acceso on driver_documents to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on driver_background_checks;
create policy acceso on driver_background_checks to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on driver_background_consents;
create policy acceso on driver_background_consents to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on driver_background_events;
create policy acceso on driver_background_events to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
drop policy if exists acceso on op_private;
create policy acceso on op_private to tolatino_app using ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = op_private.operation_id and (o.user_id = (select acceso_usuario()) or o.business_id = (select acceso_negocio())))) with check ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = op_private.operation_id and (o.user_id = (select acceso_usuario()) or o.business_id = (select acceso_negocio()))));
drop policy if exists acceso on age_attestations;
create policy acceso on age_attestations to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on driver_alcohol_certs;
create policy acceso on driver_alcohol_certs to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on alcohol_id_checks;
create policy acceso on alcohol_id_checks to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
drop policy if exists acceso on alcohol_casos;
create policy acceso on alcohol_casos to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
drop policy if exists acceso on alcohol_bloqueos;
create policy acceso on alcohol_bloqueos to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
drop policy if exists acceso on alcohol_confirmaciones;
create policy acceso on alcohol_confirmaciones to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
-- Tanda 2 (Seguridad · S-02): 0455, 0466 y 0467, misma forma con «(select …)».
drop policy if exists acceso on user_insurances;
create policy acceso on user_insurances to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on dm_threads;
create policy acceso on dm_threads to tolatino_app
  using ((select acceso_ve_todo()) or coalesce((select acceso_usuario()) in (a_user_id, b_user_id), false))
  with check ((select acceso_ve_todo()) or coalesce((select acceso_usuario()) in (a_user_id, b_user_id), false));
drop policy if exists acceso on dm_messages;
create policy acceso on dm_messages to tolatino_app
  using ((select acceso_ve_todo()) or exists (select 1 from dm_threads t where t.id = dm_messages.thread_id and coalesce((select acceso_usuario()) in (t.a_user_id, t.b_user_id), false)))
  with check ((select acceso_ve_todo()) or (coalesce(sender_user_id = (select acceso_usuario()), false) and exists (select 1 from dm_threads t where t.id = dm_messages.thread_id and coalesce((select acceso_usuario()) in (t.a_user_id, t.b_user_id), false))));
drop policy if exists acceso on payment_methods;
create policy acceso on payment_methods to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on driver_stripe_accounts;
create policy acceso on driver_stripe_accounts to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));
drop policy if exists acceso on member_payout_accounts;
create policy acceso on member_payout_accounts to tolatino_app
  using ((select acceso_ve_todo()) or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id and coalesce(m.user_id = (select acceso_usuario()), false)))
  with check ((select acceso_ve_todo()) or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id and coalesce(m.user_id = (select acceso_usuario()), false)));
drop policy if exists acceso on stripe_accounts;
create policy acceso on stripe_accounts to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));

commit;
