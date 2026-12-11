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
-- Las que ESCRIBEN como su dueño (antecedentes_*, papeles_barrido, driver_indep_al_dia) exigen al empezar quién pide (acceso_exigir_*): llamada sin
-- declarar (o por otra persona) falla con 42501. Lo que la RLS cubre y lo que no (inyección SQL): docs/diseno/plan/base-acceso.md §3.
--
-- Compatibilidad: con la app de antes (que entra como tolatino) no cambia nada (superusuario). Con la app nueva, una consulta que olvide declarar
-- devuelve cero filas: por eso el guardián exige que toda consulta a estas tablas pase por lib/acceso-db.ts.
-- compatible: las funciones que se redefinen (antecedentes_*, papeles_barrido, driver_indep_al_dia) tienen la misma firma y la misma lógica de su
-- última definición; solo exigen al empezar quién pide, y la app anterior entra como el dueño (superusuario), que pasa siempre.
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

-- Lo exigen al empezar las funciones security definer que escriben (corren como el dueño: sin esto, cualquiera que pueda llamarlas escribiría sin
-- haber declarado). El dueño (superusuario: migraciones, semilla, pruebas) pasa: es quien es la sesión, no lo que declara.
-- (El dueño que aplica las migraciones, tolatino, es el superusuario del contenedor de Postgres: POSTGRES_USER en infra/*; la puerta de apertura
-- lo comprueba. search_path y pg_catalog.pg_roles fijos: nadie lo redirige con un objeto suyo.)
create or replace function acceso_es_dueno() returns boolean language sql stable set search_path = pg_catalog, pg_temp
  as $$ select coalesce((select r.rolsuper from pg_catalog.pg_roles r where r.rolname = session_user), false) $$;
-- Solo un proceso del sistema (el webhook verificado, el barrido): ni el equipo ni la persona.
create or replace function acceso_exigir_sistema(p_que text) returns void language plpgsql stable as $$
begin
  if not (acceso_es_dueno() or acceso_texto() ~ '^sistema:[a-z0-9][a-z0-9_.-]{0,59}$') then
    raise exception 'acceso: % la llama solo el sistema (webhook verificado o barrido, declarado en esta transacción)', p_que using errcode = '42501';
  end if;
end $$;
create or replace function acceso_exigir_equipo(p_staff uuid, p_que text) returns void language plpgsql stable as $$
begin
  if not (acceso_es_dueno() or (p_staff is not null and acceso_texto() = 'equipo:' || p_staff::text)) then
    raise exception 'acceso: % la llama solo la persona del equipo que declaró (la misma que decide)', p_que using errcode = '42501';
  end if;
end $$;
create or replace function acceso_exigir_persona(p_usuario uuid, p_que text) returns void language plpgsql stable as $$
begin
  if not (acceso_es_dueno() or acceso_ve_todo() or (p_usuario is not null and acceso_usuario() = p_usuario)) then
    raise exception 'acceso: % la llama solo la persona (lo suyo), el equipo o el sistema (declarado en esta transacción)', p_que using errcode = '42501';
  end if;
end $$;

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

-- Las que escriben, como su dueño y exigiendo quién pide al empezar (la lógica de cada una, igual que en su última definición: 0272, 0275, 0284).
-- Los disparadores no se exigen: solo corren detrás de una escritura que ya pasó la política de su tabla (o de una de estas funciones, que ya exigió).
create or replace function antecedentes_aplicar(p_check bigint, p_status text, p_result text, p_report text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare k driver_background_checks;
begin
  perform acceso_exigir_sistema('antecedentes_aplicar'); -- el webhook verificado del proveedor (sistema)
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_status not in ('pending', 'clear', 'consider', 'expired', 'cancelled', 'dispute', 'dispute_closed') then raise exception 'antecedentes: estado del proveedor inválido (%)', p_status; end if;
  -- Lo que llegó antes de tiempo NO se anota: se lanza, el webhook contesta 500 y el proveedor lo reintenta (cuando ya se pueda aplicar).
  if p_status = 'dispute' and k.status in ('invited', 'pending') then raise exception 'antecedentes: la disputa llegó antes que el reporte (el proveedor reintenta)'; end if;
  if p_status = 'dispute_closed' and k.disputed_at is null then raise exception 'antecedentes: el cierre de la disputa llegó antes que la disputa (el proveedor reintenta)'; end if;
  -- Fuera de orden: el reporte llegó antes que la invitación completada. Primero en curso y después el resultado, aquí mismo.
  if p_status in ('clear', 'consider') and k.status = 'invited' then
    perform set_config('tl.antecedentes', '1', true);
    update driver_background_checks set status = 'pending' where id = k.id;
    perform set_config('tl.antecedentes', '0', true);
    k.status := 'pending';
  end if;
  -- El reporte corregido tras una disputa: queda la señal (revised_result) para Confianza, que decide; no aprueba ni cierra nada solo. 0284: el reporte
  -- que vuelve completo ES el cierre de la disputa en Checkr (report.resumed no lo es: sigue a una pausa), así que se anota el cierre aquí.
  if p_status in ('clear', 'consider') and k.disputed_at is not null and k.status in ('consider', 'adverse_pending') then
    perform set_config('tl.antecedentes', '1', true);
    update driver_background_checks set revised_result = p_status, revised_at = now(), dispute_closed_at = coalesce(dispute_closed_at, now()), report_ref = coalesce(report_ref, p_report) where id = k.id;
    perform set_config('tl.antecedentes', '0', true);
    return 'aplicado';
  end if;
  if p_status = 'clear' and k.status <> 'pending' then return 'ignorado'; end if;            -- un «clear» tardío sobre un «consider» no lo aprueba
  if p_status = 'consider' and k.status <> 'pending' then return 'ignorado'; end if;
  if p_status = 'pending' and k.status <> 'invited' then return 'ignorado'; end if;
  if p_status = 'expired' and k.status <> 'invited' then return 'ignorado'; end if;
  if p_status = 'cancelled' and k.status not in ('invited', 'pending') then return 'ignorado'; end if;
  perform set_config('tl.antecedentes', '1', true);
  if p_status = 'dispute' then
    update driver_background_checks set disputed_at = coalesce(disputed_at, now()), dispute_closed_at = null where id = k.id;
  elsif p_status = 'dispute_closed' then
    update driver_background_checks set dispute_closed_at = now() where id = k.id and disputed_at is not null;
  else
    update driver_background_checks set status = p_status, result = coalesce(p_result, result), report_ref = coalesce(report_ref, p_report) where id = k.id;
  end if;
  perform set_config('tl.antecedentes', '0', true);
  return 'aplicado';
end $$;

create or replace function antecedentes_decidir(p_check bigint, p_staff uuid, p_decision text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare k driver_background_checks; a text;
begin
  perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir'); -- la persona de Confianza que decide, la misma que declaró
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_decision not in ('approve', 'adverse', 'adverse_final') then raise exception 'antecedentes: decisión inválida'; end if;
  if p_decision = 'adverse' and k.status <> 'consider' then raise exception 'antecedentes: la decisión adversa empieza sobre un «consider»'; end if;
  if p_decision = 'approve' and k.status not in ('consider', 'adverse_pending') then raise exception 'antecedentes: solo se aprueba un «consider» (o tras la disputa)'; end if;
  if p_decision = 'adverse_final' and (k.status <> 'adverse_pending' or k.disputed_at is null) then
    raise exception 'antecedentes: el aviso final lo decide el equipo solo tras una disputa (sin disputa lo manda el barrido)';
  end if;
  a := case p_decision when 'approve' then 'clear' when 'adverse' then 'adverse_pending' else 'adverse_final' end;
  perform set_config('tl.antecedentes', '1', true);
  perform set_config('tl.antecedentes_equipo', '1', true);
  update driver_background_checks set status = a, decided_by = p_staff where id = k.id;
  perform set_config('tl.antecedentes_equipo', '0', true);
  perform set_config('tl.antecedentes', '0', true);
  return a;
end $$;

create or replace function antecedentes_adversa_final(p_check bigint) returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('antecedentes_adversa_final'); -- el barrido
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'adverse_final' where id = p_check and status = 'adverse_pending' and disputed_at is null;
  perform set_config('tl.antecedentes', '0', true);
  return (select status from driver_background_checks where id = p_check);
end $$;

create or replace function antecedentes_cancelar(p_check bigint) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare k driver_background_checks;
begin
  perform acceso_exigir_persona((select c.user_id from driver_background_checks c where c.id = p_check), 'antecedentes_cancelar'); -- la persona, la suya
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  -- El servidor, cuando el proveedor no pudo crear la invitación: nada más. Retirar una verificación es antecedentes_retirar (una persona de Confianza).
  if k.status <> 'invited' or k.invitation_ref is not null then
    raise exception 'antecedentes: retirar una verificación lo hace una persona de Confianza (sin persona, solo la invitación que el proveedor no creó)';
  end if;
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = k.id;
  perform set_config('tl.antecedentes', '0', true);
  return 'cancelled';
end $$;

create or replace function antecedentes_retirar(p_check bigint, p_staff uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare k driver_background_checks;
begin
  perform acceso_exigir_equipo(p_staff, 'antecedentes_retirar'); -- la persona de Confianza que retira, la misma que declaró
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_staff is null or not equipo_puede(p_staff, 'conf', 'retirar') then raise exception 'antecedentes: retirar una verificación lo hace una persona de Confianza'; end if;
  if not exists (select 1 from staff_members m where m.user_id = p_staff and m.status = 'active' and (cardinality(m.cities) = 0 or k.city_id = any(m.cities))) then
    raise exception 'antecedentes: esa verificación no es de tu ciudad';
  end if;
  if cuenta_que_queda(p_staff) = cuenta_que_queda(k.user_id) then raise exception 'antecedentes: nadie retira su propia verificación'; end if;
  if k.status not in ('invited', 'pending', 'consider', 'adverse_pending', 'clear') then return k.status; end if;
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = k.id;
  perform set_config('tl.antecedentes', '0', true);
  return 'cancelled';
end $$;

create or replace function antecedentes_cuenta_borrada(p_check bigint) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare k driver_background_checks;
begin
  perform acceso_exigir_sistema('antecedentes_cuenta_borrada'); -- el barrido
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if not exists (select 1 from users u where u.id = k.user_id and u.status = 'deleted') then
    raise exception 'antecedentes: solo se cancela sola la verificación de una cuenta borrada';
  end if;
  if k.status not in ('invited', 'pending', 'consider', 'adverse_pending') then return k.status; end if;
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = k.id;
  perform set_config('tl.antecedentes', '0', true);
  return 'cancelled';
end $$;

create or replace function papeles_barrido(lim integer default 500) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare nd integer; nc integer; np integer := 0; u uuid; act uuid[] := '{}'; tanda integer := least(greatest(coalesce(lim, 500), 1), 200);
        desde uuid; ult uuid; n integer;
begin
  perform acceso_exigir_sistema('papeles_barrido'); -- el barrido
  with v as (select d.id from driver_documents d where d.status = 'approved' and d.expires_on < hoy_en_ciudad(d.city_id)
              order by d.expires_on, d.id limit lim for update skip locked),
       x as (update driver_documents d set status = 'expired' from v where d.id = v.id returning 1)
  select count(*) into nd from x;
  perform set_config('tl.antecedentes', '1', true);
  with v as (select c.id from driver_background_checks c where c.status = 'clear' and c.renew_due < hoy_en_ciudad(c.city_id)
              order by c.renew_due, c.id limit lim for update skip locked),
       x as (update driver_background_checks c set status = 'expired' from v where c.id = v.id returning 1)
  select count(*) into nc from x;
  perform set_config('tl.antecedentes', '0', true);
  -- Quien quedó activo sin papeles sin pasar por arriba (p. ej. una verificación cancelada): también se pausa. Por tandas rotativas (índice
  -- driver_profiles_indep_activos).
  select nullif(m.ultimo, '')::uuid into desde from papeles_barrido_marca m where m.k = 'activos' for update;
  n := 0; ult := null;
  for u in select p.user_id from driver_profiles p where p.indep_status = 'active' and p.user_id > coalesce(desde, '00000000-0000-0000-0000-000000000000'::uuid)
            order by p.user_id limit tanda loop
    n := n + 1; ult := u;
    if not driver_papeles_vigentes(u) then perform driver_indep_al_dia(u); np := np + 1; end if;
  end loop;
  update papeles_barrido_marca set ultimo = case when n < tanda then null else ult::text end where k = 'activos';
  -- Quien ya cumple todo y sigue en el alta o en pausa por sus papeles (lo último en arreglarse fue la cuenta de pagos, que no dispara nada aquí): se
  -- activa. Por tandas rotativas (índice driver_profiles_indep_por_activar); a quien activa lo devuelve para su aviso.
  select nullif(m.ultimo, '')::uuid into desde from papeles_barrido_marca m where m.k = 'por_activar' for update;
  n := 0; ult := null;
  for u in select p.user_id from driver_profiles p
            where p.indep_status in ('applying', 'review', 'paused')
              and (p.indep_status in ('applying', 'review') or (p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)'))
              and p.user_id > coalesce(desde, '00000000-0000-0000-0000-000000000000'::uuid)
            order by p.user_id limit tanda loop
    n := n + 1; ult := u;
    if driver_indep_requisitos(u) and driver_indep_al_dia(u) = 'active' then act := act || u; end if;
  end loop;
  update papeles_barrido_marca set ultimo = case when n < tanda then null else ult::text end where k = 'por_activar';
  return jsonb_build_object('documentos', nd, 'verificaciones', nc, 'pausados', np, 'activados', to_jsonb(act));
end $$;

create or replace function driver_indep_al_dia(u uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare p driver_profiles; falta text;
begin
  perform acceso_exigir_persona(u, 'driver_indep_al_dia'); -- la persona (sus papeles), el equipo o el sistema; también desde los disparadores
  select * into p from driver_profiles where user_id = u for update;
  if p.user_id is null or p.indep_status in ('none', 'suspended', 'ended') then return p.indep_status; end if;
  falta := driver_papeles_falta(u);
  if falta is null then
    if p.indep_status in ('applying', 'review') or (p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)') then
      update driver_profiles set indep_status = 'active', indep_status_reason = null where user_id = u;
      return 'active';
    end if;
  elsif p.indep_status = 'active' and falta ~ '^(papeles:|antecedentes$)' then
    update driver_profiles set indep_status = 'paused', indep_status_reason = falta where user_id = u;
    return 'paused';
  elsif p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)' and falta ~ '^(papeles:|antecedentes$)' and p.indep_status_reason is distinct from falta then
    update driver_profiles set indep_status_reason = falta where user_id = u;
  elsif p.indep_status = 'applying' and (select count(distinct d.kind) from driver_documents d
                                          where d.user_id = u and d.status in ('pending', 'approved') and d.expires_on >= hoy_en_ciudad(d.city_id)) = 3 then
    update driver_profiles set indep_status = 'review' where user_id = u;
    return 'review';
  end if;
  return p.indep_status;
end $$;

-- «¿Esta operación tiene algo privado?» sin abrir la fila (El Compa no habla de esas operaciones, sea quien sea quien pregunte).
create or replace function op_tiene_privado(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp
  as $$ select exists (select 1 from op_private where operation_id = p_op) $$;

-- Los disparadores (como su dueño) no los ejecuta nadie a mano: PUBLIC tampoco (guardián rolesMinimoPrivilegio).
revoke execute on function driver_documents_antes(), driver_documents_sin_vaciar(), driver_documents_despues(), driver_background_consents_antes(),
  driver_background_checks_antes(), driver_background_checks_tope() from public;
-- Las que se llaman desde la app: solo la app (y el dueño).
revoke execute on function driver_antecedentes_vigentes(uuid), driver_documentos_vigentes(uuid), driver_papeles_falta(uuid), driver_indep_al_dia(uuid),
  antecedentes_aplicar(bigint, text, text, text), antecedentes_decidir(bigint, uuid, text), antecedentes_adversa_final(bigint), antecedentes_cancelar(bigint),
  antecedentes_retirar(bigint, uuid), antecedentes_cuenta_borrada(bigint), papeles_barrido(integer), op_tiene_privado(bigint) from public;
grant execute on function driver_antecedentes_vigentes(uuid), driver_documentos_vigentes(uuid), driver_papeles_falta(uuid), driver_indep_al_dia(uuid),
  antecedentes_aplicar(bigint, text, text, text), antecedentes_decidir(bigint, uuid, text), antecedentes_adversa_final(bigint), antecedentes_cancelar(bigint),
  antecedentes_retirar(bigint, uuid), antecedentes_cuenta_borrada(bigint), papeles_barrido(integer), op_tiene_privado(bigint) to tolatino_app;

commit;
