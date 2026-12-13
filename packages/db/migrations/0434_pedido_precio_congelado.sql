-- 0434 · 9dd-10 · Cierre del cargo de servicio (BO, LAUNCH «Cargo de servicio (SF, 11 dic)»). Solo expande; nada se borra (estados).
-- (1) operations_totales_fijos: en un pedido de comida o del mercado, el precio que vio la persona y se congeló al pedir (subtotal, impuesto, envío,
--     propina, descuento y total) no cambia después con un UPDATE (como los cargos: operations_cargos_fijos, 0415; y el envío y la propina de Drive:
--     operations_drive_fijo, 0422, que corre antes por su nombre). Las demás operaciones (citas, apartados, rentas, viajes, el total escrito) siguen
--     cambiando su total como hoy: el disparador solo mira kind 'order' y 'market_order', que el código nunca actualiza en esas columnas.
-- (2) payment_actions.status 'soltada': la verificación del banco (3-D Secure) de un pedido que la persona ya no va a usar (el precio cambió y la pantalla
--     manda otra clave; o la misma clave con otro monto) se suelta en Stripe en el acto y queda anotada así (lib/cobros.ts › soltarVerificacionVieja), en
--     vez de quedar retenida hasta que la suelte el barrido (verificacion_min). Pasa de 'pendiente' o 'verificada' a 'soltada', y de ahí a nada.
-- (3) biz_comision_cambio: el aviso a cada negocio al programar un cambio de comisión (Super Admin › Planes › Comisiones; y Márgenes de una ciudad
--     cuando cambia su comisión), en español e inglés, una vez por negocio y cambio (lib/comision-aviso.ts, con notif_once). Sin grupo que lo apague:
--     es dinero.
-- El índice de operations.margin_rule_id va aparte (0435, concurrente: operations es una tabla grande, guardián migracionGrandeSinBloqueo).
-- compatible: (1) la app anterior nunca actualiza esas columnas en un pedido (solo las inserta); (2) el check solo amplía lo permitido y el disparador deja
-- exactamente las transiciones de antes más las dos nuevas, que la app anterior no pide; (3) plantilla nueva que la app anterior no usa.
-- Volver atrás: drop trigger operations_totales_fijos; lo demás puede quedar (la app anterior no lo lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) El precio del pedido, congelado ════════════════════
create or replace function operations_totales_fijos() returns trigger language plpgsql as $$
begin
  if (new.subtotal_cents, new.tax_cents, new.delivery_cents, new.tip_cents, new.discount_cents, new.total_cents)
     is distinct from (old.subtotal_cents, old.tax_cents, old.delivery_cents, old.tip_cents, old.discount_cents, old.total_cents) then
    raise exception 'pedido: el precio que vio la persona se congela al pedir y no cambia' using errcode = '23514', hint = 'pedido_total';
  end if;
  return new;
end $$;
drop trigger if exists operations_totales_fijos on operations;
create trigger operations_totales_fijos before update of subtotal_cents, tax_cents, delivery_cents, tip_cents, discount_cents, total_cents on operations
  for each row when (old.kind in ('order', 'market_order')) execute function operations_totales_fijos();

-- ════════════════════ (2) La verificación del banco que se suelta ════════════════════
alter table payment_actions drop constraint if exists payment_actions_status_check;
alter table payment_actions add constraint payment_actions_status_check check (status in ('pendiente', 'verificada', 'fallo', 'vencida', 'soltada'));
create or replace function payment_actions_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'una verificación del banco no se borra (estados)'; end if;
  if tg_op = 'INSERT' then new.notice_tries := 0; new.notice_try_at := null; new.notice_unsent_at := null; return new; end if;
  if (new.pi, new.base_idem, new.idem, new.user_id, new.business_id, new.kind, new.amount_cents, new.pm, new.created_at, new.operation_id) is distinct from
     (old.pi, old.base_idem, old.idem, old.user_id, old.business_id, old.kind, old.amount_cents, old.pm, old.created_at, old.operation_id) then
    raise exception 'de una verificación solo cambia su estado';
  end if;
  -- 0434 · 'soltada': la retención de una verificación que ya no se usa se soltó en Stripe (desde pendiente o verificada; no vuelve).
  if new.status <> old.status and not ((old.status = 'pendiente' and new.status in ('verificada', 'fallo', 'vencida', 'soltada')) or (old.status = 'verificada' and new.status in ('vencida', 'soltada'))) then
    raise exception 'verificacion_estado: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status <> old.status then new.done_at := now(); end if;
  -- Los intentos del aviso que no quedaron: de uno en uno y solo mientras todavía se manda; su hora la pone la base.
  if new.notice_tries is distinct from old.notice_tries then
    if old.notice_unsent_at is not null or new.notice_tries is distinct from old.notice_tries + 1 then
      raise exception 'verificacion_aviso: los intentos no pasan de % a %', old.notice_tries, new.notice_tries;
    end if;
    new.notice_try_at := now();
  elsif new.notice_try_at is distinct from old.notice_try_at then
    raise exception 'verificacion_aviso: notice_try_at lo pone la base';
  end if;
  -- «Ya no se manda»: una vez, solo con el intento que lo cierra; su hora la pone la base.
  if new.notice_unsent_at is distinct from old.notice_unsent_at then
    if old.notice_unsent_at is not null or new.notice_unsent_at is null or new.notice_tries is distinct from old.notice_tries + 1 then
      raise exception 'verificacion_aviso: «ya no se manda» solo con el intento que lo cierra, una vez';
    end if;
    new.notice_unsent_at := now();
  end if;
  return new;
end $$;
drop trigger if exists payment_actions_antes on payment_actions;
create trigger payment_actions_antes before insert or update or delete on payment_actions for each row execute function payment_actions_antes();

-- ════════════════════ (3) El aviso del cambio de comisión ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('biz_comision_cambio', 'biz', null, true, 'sin_push', true, false, '{"es":"Cambia la comisión de To''Latino","en":"To''Latino''s fee is changing"}', '{"es":"{negocio}: la comisión de {tipo} pasa de {antes} a {despues} desde el {fecha}{donde}. Lo ya vendido no cambia.","en":"{negocio}: the fee on {tipo} goes from {antes} to {despues} starting {fecha}{donde}. Past sales do not change."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
