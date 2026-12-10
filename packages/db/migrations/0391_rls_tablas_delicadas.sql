-- 0391 · E5 (decisión BM, 10 dic) · RLS en las tablas de datos delicados, tanda 1: los papeles y los antecedentes del repartidor y op_private (la nota
-- cifrada de salud y del trámite, los datos del niño, la dirección de la casa, el destinatario del envío). La lista, con su motivo y su tanda, en
-- packages/db/rls.json; el diseño en docs/diseno/plan/base-acceso.md §3. Guardián rlsTablasDelicadas; al revés: pruebas/alreves/alrevesRls.cjs.
--
-- Cómo: la app entra como tolatino_app (0390, sin bypassrls) y declara quién pide en cada transacción que toca estas tablas: lib/acceso-db.ts pone
-- «tolatino.acceso» (set_config local a la transacción) en usuario:<uuid>, negocio:<id>, equipo:<uuid> o sistema:<etiqueta>, DESPUÉS de que el servidor
-- comprobó el permiso como siempre. La base es la segunda capa: sin declaración, ninguna fila (falla cerrada); la persona, solo las suyas; el negocio,
-- las de sus operaciones; el equipo y el sistema, todas. El dueño (tolatino, superusuario: migraciones, semilla, pruebas) no pasa por aquí.
-- Las funciones y disparadores que ya cuidan estas tablas (alta, revisión, antecedentes, barrido) pasan a correr como su dueño (security definer, con
-- search_path fijo): su lógica no cambia y ven lo que tenían que ver aunque quien las llame no vea la fila. op_tiene_privado(op) responde «tiene algo
-- privado» sin abrir la fila (El Compa no debe hablar de esas operaciones; sin esto, la comprobación «not exists» se invertiría en silencio).
-- La vista driver_documents_now pasa a security_invoker: si no, leería como su dueño y se saltaría RLS.
--
-- Compatibilidad: con la app de antes (que entra como tolatino) no cambia nada (superusuario). Con la app nueva, una consulta que olvide declarar
-- devuelve cero filas: por eso el guardián exige que toda consulta a estas tablas pase por lib/acceso-db.ts.
-- Vuelta atrás: alter table … no force row level security, disable row level security; drop policy …; alter view driver_documents_now reset
-- (security_invoker); las funciones vuelven a security invoker. Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── Quién pide (lo que declaró lib/acceso-db.ts en esta transacción) ──
create or replace function acceso_texto() returns text language sql stable parallel safe
  as $$ select coalesce(current_setting('tolatino.acceso', true), '') $$;
create or replace function acceso_ve_todo() returns boolean language sql stable parallel safe
  as $$ select acceso_texto() ~ '^(equipo:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|sistema:[a-z0-9][a-z0-9_.-]{0,59})$' $$;
create or replace function acceso_usuario() returns uuid language sql stable parallel safe
  as $$ select case when acceso_texto() ~ '^usuario:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then substr(acceso_texto(), 9)::uuid end $$;
create or replace function acceso_negocio() returns text language sql stable parallel safe
  as $$ select case when acceso_texto() ~ '^negocio:[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$' then substr(acceso_texto(), 9) end $$;

-- ── Las tablas: RLS forzada y una política por tabla, solo para el rol de la app (la lectura y el monitor no ven ninguna fila) ──
alter table driver_documents enable row level security;
alter table driver_documents force row level security;
drop policy if exists acceso on driver_documents;
create policy acceso on driver_documents to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

alter table driver_background_checks enable row level security;
alter table driver_background_checks force row level security;
drop policy if exists acceso on driver_background_checks;
create policy acceso on driver_background_checks to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

alter table driver_background_consents enable row level security;
alter table driver_background_consents force row level security;
drop policy if exists acceso on driver_background_consents;
create policy acceso on driver_background_consents to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

-- Los eventos del proveedor (el informe, el resultado): solo el webhook verificado, el barrido y el equipo.
alter table driver_background_events enable row level security;
alter table driver_background_events force row level security;
drop policy if exists acceso on driver_background_events;
create policy acceso on driver_background_events to tolatino_app
  using (acceso_ve_todo()) with check (acceso_ve_todo());

-- op_private: la persona de la operación o su negocio (y el equipo, el barrido).
alter table op_private enable row level security;
alter table op_private force row level security;
drop policy if exists acceso on op_private;
create policy acceso on op_private to tolatino_app
  using (acceso_ve_todo() or exists (select 1 from operations o where o.id = op_private.operation_id and (o.user_id = acceso_usuario() or o.business_id = acceso_negocio())))
  with check (acceso_ve_todo() or exists (select 1 from operations o where o.id = op_private.operation_id and (o.user_id = acceso_usuario() or o.business_id = acceso_negocio())));

-- La vista lee con los derechos de quien consulta (si no, con los de su dueño: sin RLS).
alter view driver_documents_now set (security_invoker = true);

-- ── Lo que ya cuida estas tablas corre como su dueño (su lógica no cambia) ──
alter function driver_documents_antes() security definer set search_path = public, pg_temp;
alter function driver_documents_sin_vaciar() security definer set search_path = public, pg_temp;
alter function driver_documents_despues() security definer set search_path = public, pg_temp;
alter function driver_background_consents_antes() security definer set search_path = public, pg_temp;
alter function driver_background_checks_antes() security definer set search_path = public, pg_temp;
alter function driver_background_checks_tope() security definer set search_path = public, pg_temp;
alter function driver_antecedentes_vigentes(uuid) security definer set search_path = public, pg_temp;
alter function driver_documentos_vigentes(uuid) security definer set search_path = public, pg_temp;
alter function driver_papeles_falta(uuid) security definer set search_path = public, pg_temp;
alter function driver_indep_al_dia(uuid) security definer set search_path = public, pg_temp;
alter function antecedentes_aplicar(bigint, text, text, text) security definer set search_path = public, pg_temp;
alter function antecedentes_decidir(bigint, uuid, text) security definer set search_path = public, pg_temp;
alter function antecedentes_adversa_final(bigint) security definer set search_path = public, pg_temp;
alter function antecedentes_cancelar(bigint) security definer set search_path = public, pg_temp;
alter function antecedentes_retirar(bigint, uuid) security definer set search_path = public, pg_temp;
alter function antecedentes_cuenta_borrada(bigint) security definer set search_path = public, pg_temp;
alter function papeles_barrido(integer) security definer set search_path = public, pg_temp;

-- «¿Esta operación tiene algo privado?» sin abrir la fila (El Compa no habla de esas operaciones, sea quien sea quien pregunte).
create or replace function op_tiene_privado(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp
  as $$ select exists (select 1 from op_private where operation_id = p_op) $$;

-- Las que se llaman desde la app: solo la app (y el dueño). Los disparadores no se llaman a mano.
revoke execute on function driver_antecedentes_vigentes(uuid), driver_documentos_vigentes(uuid), driver_papeles_falta(uuid), driver_indep_al_dia(uuid),
  antecedentes_aplicar(bigint, text, text, text), antecedentes_decidir(bigint, uuid, text), antecedentes_adversa_final(bigint), antecedentes_cancelar(bigint),
  antecedentes_retirar(bigint, uuid), antecedentes_cuenta_borrada(bigint), papeles_barrido(integer), op_tiene_privado(bigint) from public;
grant execute on function driver_antecedentes_vigentes(uuid), driver_documentos_vigentes(uuid), driver_papeles_falta(uuid), driver_indep_al_dia(uuid),
  antecedentes_aplicar(bigint, text, text, text), antecedentes_decidir(bigint, uuid, text), antecedentes_adversa_final(bigint), antecedentes_cancelar(bigint),
  antecedentes_retirar(bigint, uuid), antecedentes_cuenta_borrada(bigint), papeles_barrido(integer), op_tiene_privado(bigint) to tolatino_app;

commit;
