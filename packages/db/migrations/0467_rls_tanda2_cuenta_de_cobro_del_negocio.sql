-- 0467 · Seguridad · S-02 · RLS en las tablas de datos delicados, tanda 2 (tercera parte): la cuenta de cobro de cada negocio (stripe_accounts), la
-- cuenta conectada de Stripe con su banco (últimos 4), lo que Stripe pide, la pausa de los pagos y su motivo. La lista, con su motivo, en
-- packages/db/rls.json; el diseño en docs/diseno/plan/base-acceso.md §3. Guardián rlsTablasDelicadas; al revés: pruebas/alreves/alrevesRls.cjs.
--
-- Como Stripe Connect y Shopify Payments: la cuenta conectada la ven y la gestionan su titular (el negocio dueño, desde su panel › Cobros) y la
-- plataforma (el equipo con su permiso y el sistema: webhook de Stripe verificado, pago del martes, pausas, conciliación). Nadie más.
--
-- Cómo, igual que 0391, 0455 y 0466: RLS forzada y una política, solo para tolatino_app. Quién pide lo declara el servidor (lib/acceso-db.ts) después de
-- comprobar el permiso como siempre; la comparación con el negocio que declara es cerrada (coalesce(…, false)): sin declaración, ninguna fila.
--   stripe_accounts   el negocio, su cuenta (lee y escribe); el equipo y el sistema. Una persona no ve ninguna.
-- Lo que la compra de un cliente necesita saber de la cuenta del negocio sin ver la fila va por una función como su dueño que responde solo eso:
--   negocio_cuenta_cobro(b)   la cuenta (a nombre de quién sale el cobro), si cobra y si sus pagos están en pausa; ni el banco, ni lo que pide Stripe,
--                             ni el motivo de la pausa, ni quién la puso. La usan la cita, la inscripción, la noche, el boleto, el pedido, el plan, la
--                             renta, el estimado, el recobro de Drive, los barridos de planes y los filtros del Super Admin.
-- El disparador de las liquidaciones de eventos (event_settlements_antes, 0318) lee la cuenta: pasa a correr como su dueño (su lógica no cambia).
-- payments_alcohol_obo (0441) ya corre como su dueño.
-- compatible: ninguna función cambia de firma ni de lógica; la app anterior entra como el dueño (superusuario), que pasa siempre.
-- Vuelta atrás: alter table stripe_accounts no force row level security, disable row level security; drop policy acceso on stripe_accounts;
-- alter function event_settlements_antes() security invoker; drop function negocio_cuenta_cobro(text). Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── La cuenta de cobro del negocio: solo el negocio dueño (y el equipo y el sistema) ──
alter table stripe_accounts enable row level security;
alter table stripe_accounts force row level security;
drop policy if exists acceso on stripe_accounts;
create policy acceso on stripe_accounts to tolatino_app
  using (acceso_ve_todo() or coalesce(business_id = acceso_negocio(), false)) with check (acceso_ve_todo() or coalesce(business_id = acceso_negocio(), false));

-- ── Lo que ya cuida esta tabla corre como su dueño (su lógica no cambia) ──
alter function event_settlements_antes() security definer set search_path = public, pg_temp;

-- Lo que la compra sabe sin ver la fila: la cuenta, si cobra y si sus pagos están en pausa. Cero o una fila.
create or replace function negocio_cuenta_cobro(p_negocio text) returns table (cuenta text, cobra boolean, pausada boolean) language sql stable security definer set search_path = public, pg_temp
  as $$ select a.stripe_account_id, a.charges_enabled, a.payouts_paused from stripe_accounts a where a.business_id = p_negocio $$;

revoke execute on function event_settlements_antes() from public;
revoke execute on function negocio_cuenta_cobro(text) from public;
grant execute on function negocio_cuenta_cobro(text) to tolatino_app;

commit;
