-- 0466 · Seguridad · S-02 · RLS en las tablas de datos delicados, tanda 2 (segunda parte): los datos de pago de cada quien. Las tarjetas guardadas de la
-- persona (payment_methods), la cuenta de pagos del repartidor independiente (driver_stripe_accounts) y la cuenta de cobro propia de una silla rentada
-- (member_payout_accounts). La lista, con su motivo, en packages/db/rls.json; el diseño en docs/diseno/plan/base-acceso.md §3. Guardián
-- rlsTablasDelicadas; al revés: pruebas/alreves/alrevesRls.cjs.
--
-- Cómo, igual que 0391 y 0455: RLS forzada y una política por tabla, solo para tolatino_app. Quién pide lo declara el servidor (lib/acceso-db.ts) después
-- de comprobar el permiso como siempre; las comparaciones con quién pide son cerradas (coalesce(…, false)): sin declaración, ninguna fila.
--   payment_methods         la persona, sus tarjetas; el equipo (Usuarios 360 › Dinero, Confianza › la misma tarjeta en varias cuentas) y el sistema.
--   driver_stripe_accounts  el repartidor, su cuenta; el equipo (Transacciones, pausar pagos) y el sistema (webhook de Stripe, pago del lunes).
--   member_payout_accounts  la persona de esa silla (su cuenta); el negocio de la silla LEE su estado (panel › Sillas); el equipo y el sistema. Escribe
--                           solo la persona de la silla, el equipo o el sistema (with check más estrecho que using): el negocio no toca la cuenta del barbero.
-- Lo que el resto necesita saber sin ver la fila va por funciones como su dueño que responden solo eso:
--   tarjeta_resumen(pm)        marca y últimos 4 de la tarjeta que paga un plan o un patrocinio (panel del negocio, avisos al dueño).
--   tarjeta_viva(u, pm)        sí/no: esa tarjeta está viva y es de esa persona (dentro de la transacción de un cobro, del plan, de la renta o de Mandao).
--   silla_cuenta_cobro(m)      la cuenta de cobro de una silla con cobros activos (la reserva: a nombre de quién sale el cobro), o nulo.
-- Las funciones que leen estas tablas pasan a correr como su dueño (security definer, search_path fijo): los disparadores, lo del despacho
-- (driver_indep_requisitos, driver_puede_recibir_indep). driver_cobro_ahora exige a la persona (o al equipo o al sistema) al empezar;
-- tarjetas_en_varias_cuentas, solo al equipo o al sistema.
-- compatible: las funciones que se redefinen tienen la misma firma y la misma lógica (0141, 0274); solo exigen quién pide al empezar, y la app anterior
-- entra como el dueño (superusuario), que pasa siempre.
-- Vuelta atrás: alter table … no force row level security, disable row level security; drop policy acceso on …; las funciones vuelven a security invoker
-- (y a su cuerpo anterior); drop function tarjeta_resumen, tarjeta_viva, silla_cuenta_cobro. Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── Las tarjetas guardadas: solo su dueña ──
alter table payment_methods enable row level security;
alter table payment_methods force row level security;
drop policy if exists acceso on payment_methods;
create policy acceso on payment_methods to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

-- ── La cuenta de pagos del repartidor independiente: solo él ──
alter table driver_stripe_accounts enable row level security;
alter table driver_stripe_accounts force row level security;
drop policy if exists acceso on driver_stripe_accounts;
create policy acceso on driver_stripe_accounts to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

-- ── La cuenta de cobro de una silla rentada: la persona de la silla; su negocio solo lee ──
alter table member_payout_accounts enable row level security;
alter table member_payout_accounts force row level security;
drop policy if exists acceso on member_payout_accounts;
create policy acceso on member_payout_accounts to tolatino_app
  using (acceso_ve_todo() or coalesce(business_id = acceso_negocio(), false) or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id and coalesce(m.user_id = acceso_usuario(), false)))
  with check (acceso_ve_todo() or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id and coalesce(m.user_id = acceso_usuario(), false)));

-- ── Lo que ya cuida estas tablas corre como su dueño (su lógica no cambia) ──
alter function review_accounts_antes() security definer set search_path = public, pg_temp;
alter function driver_stripe_accounts_antes() security definer set search_path = public, pg_temp;
alter function driver_payouts_antes() security definer set search_path = public, pg_temp;
alter function driver_indep_requisitos(uuid) security definer set search_path = public, pg_temp;
alter function driver_puede_recibir_indep(uuid) security definer set search_path = public, pg_temp;

-- Lo que se puede saber sin ver la fila: solo la marca y los últimos 4 de una tarjeta por su referencia de Stripe (la que el plan o el patrocinio guardan).
create or replace function tarjeta_resumen(p_pm text) returns table (marca text, l4 text, activa boolean) language sql stable security definer set search_path = public, pg_temp
  as $$ select m.brand, m.last4, m.status = 'active' from payment_methods m where m.stripe_pm_id = p_pm $$;
-- Sí o no: la tarjeta está viva y es de esa persona. Nunca nulo.
create or replace function tarjeta_viva(p_usuario uuid, p_pm text) returns boolean language sql stable security definer set search_path = public, pg_temp
  as $$ select coalesce(exists (select 1 from payment_methods m where m.user_id = p_usuario and m.stripe_pm_id = p_pm and m.status = 'active'), false) $$;
-- La cuenta de cobro de una silla con cobros activos (a nombre de quién sale el cobro de su cita), o nulo: ni el banco ni lo que pide Stripe.
create or replace function silla_cuenta_cobro(p_miembro uuid) returns text language sql stable security definer set search_path = public, pg_temp
  as $$ select mp.stripe_account_id from member_payout_accounts mp where mp.member_id = p_miembro and mp.charges_enabled $$;

-- Confianza › la misma tarjeta en varias cuentas: solo el equipo o el sistema (la lógica, la de 0141).
create or replace function tarjetas_en_varias_cuentas(minimo integer, dias integer default 90)
returns table (huella text, cuentas integer, ultima timestamptz) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('tarjetas_en_varias_cuentas');
  return query
  with u as (
    select card_fingerprint as h, user_id, created_at from payment_methods where card_fingerprint is not null and created_at > now() - make_interval(days => dias)
    union all
    select card_fingerprint, user_id, created_at from payments where card_fingerprint is not null and created_at > now() - make_interval(days => dias))
  select u.h, count(distinct u.user_id)::int, max(u.created_at) from u group by u.h having count(distinct u.user_id) >= greatest(2, minimo) order by 2 desc, 3 desc limit 200;
end $$;

-- «Cobrar ahora» del repartidor: la persona, lo suyo (o el equipo o el sistema). La lógica, la de 0274.
create or replace function driver_cobro_ahora(u uuid) returns table (razon text, monto integer, cargo integer, disponible bigint, minimo integer)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint; m bigint; m2 bigint;
begin
  perform acceso_exigir_lectura(u, 'driver_cobro_ahora');
  disp := driver_disponible(u); disponible := disp; monto := null; cargo := null; minimo := null; razon := null;
  if not repartidor_dinero_on(u) or not flag_para('repartidor.cobrar_ahora', u) then razon := 'apagado'; return next; return; end if;
  select * into a from driver_stripe_accounts x where x.user_id = u;
  if a.user_id is null or a.status <> 'enabled' or not a.payouts_enabled then razon := 'sin_cuenta'; return next; return; end if;
  if a.payouts_paused then razon := 'pausa'; return next; return; end if;
  if not a.instant_enabled then razon := 'sin_instante'; return next; return; end if;
  r := reparto_tarifa_vigente(a.city_id);
  if r.id is null then razon := 'sin_tarifa'; return next; return; end if;
  minimo := r.cashout_min_cents;
  select c.timezone into tz from cities c where c.id = a.city_id;
  select count(*) into hoy from driver_payouts x where x.user_id = u and x.kind = 'instant' and x.status not in ('failed', 'reversed')
     and (x.created_at at time zone coalesce(tz, 'America/New_York'))::date = (now() at time zone coalesce(tz, 'America/New_York'))::date;
  if hoy >= r.cashout_per_day then razon := 'veces'; return next; return; end if;
  -- Lo máximo con monto + cargo <= disponible: en el tramo fijo (hasta el umbral) y en el del porcentaje (después); el cargo no sube parejo, se prueba cada tramo.
  m := least(r.cashout_threshold_cents::bigint, disp - r.cashout_fixed_cents);
  m2 := floor(disp::numeric * 10000 / (10000 + r.cashout_bp));
  while m2 > r.cashout_threshold_cents and m2 + ceil(m2::numeric * r.cashout_bp / 10000) > disp loop m2 := m2 - 1; end loop;
  if m2 > r.cashout_threshold_cents then m := greatest(coalesce(m, 0), m2); end if;
  if m is null or m < 1 then razon := 'sin_saldo'; return next; return; end if;
  if m < r.cashout_min_cents then razon := 'minimo'; return next; return; end if;
  monto := m::integer; cargo := driver_cobro_cargo(r, monto);
  return next;
end $$;

revoke execute on function review_accounts_antes(), driver_stripe_accounts_antes(), driver_payouts_antes() from public;
revoke execute on function driver_indep_requisitos(uuid), driver_puede_recibir_indep(uuid), tarjeta_resumen(text), tarjeta_viva(uuid, text), silla_cuenta_cobro(uuid),
  tarjetas_en_varias_cuentas(integer, integer), driver_cobro_ahora(uuid) from public;
grant execute on function driver_indep_requisitos(uuid), driver_puede_recibir_indep(uuid), tarjeta_resumen(text), tarjeta_viva(uuid, text), silla_cuenta_cobro(uuid),
  tarjetas_en_varias_cuentas(integer, integer), driver_cobro_ahora(uuid) to tolatino_app;

commit;
