-- 0335 · E7 (migraciones a escala). Valida los checks y llaves que entraron «not valid» para no recorrer su tabla bajo el candado exclusivo de
-- «add constraint» (0214 media, 0264 follows, 0266 refunds y event_settlements (0318), 0284 driver_documents, 0312 delivery_quotes, 0315
-- delivery_messages, 0320 notifications, phone_messages y notif_templates). Lo nuevo ya los cumplía (la base los exige a cada escritura); lo que ya
-- estaba lo cumple porque cada uno solo ensancha un check anterior o nació con lo de antes en regla (cada migración lo dice).
-- «validate constraint» toma SHARE UPDATE EXCLUSIVE: recorre la tabla SIN frenar lecturas ni escrituras (solo espera a otro alter de la misma tabla);
-- una llave toma además ROW SHARE de la tabla a la que apunta. Tope (guardián migracionConTope): lock_timeout 5 s y statement_timeout 1 min.
-- Nunca para el despliegue: si una fila vieja no lo cumple (check_violation / foreign_key_violation), si la tabla sigue tomada (lock_not_available)
-- o si recorrerla pasa de 1 min (query_canceled por el statement_timeout), ese queda «not valid» como estaba (WARNING en el registro del despliegue,
-- con su nombre y el motivo) y se sigue con los demás; se sigue exigiendo a todo lo que se escribe, como hasta hoy. Cada validación es su PROPIA
-- sentencia (una llamada a la función temporal pg_temp.validar_0335, que muere con la sesión): el minuto vale para cada una, no para todas juntas.
-- No se tocan a propósito: operations_nota_sin_numeros (0094) y payments_cobro_hasta_lo_retenido (0148), que solo valen para lo nuevo (lo viejo de
-- antes no los cumple por diseño).
-- compatible: no cambia ninguna definición; la app anterior escribe lo mismo que hoy.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create function pg_temp.validar_0335(t text, c text) returns void language plpgsql as $f$
begin
  if not exists (select 1 from pg_constraint k where k.conrelid = to_regclass(t) and k.conname = c and not k.convalidated) then return; end if;
  execute format('alter table %s validate constraint %I', to_regclass(t), c);
exception when check_violation or foreign_key_violation or lock_not_available or query_canceled then
  raise warning '0335: % de % queda «not valid» (%: %); se sigue exigiendo a lo nuevo', c, t, sqlstate, sqlerrm;
end $f$;
select pg_temp.validar_0335('media', 'media_owner_kind_check');
select pg_temp.validar_0335('follows', 'follows_fin_ck');
select pg_temp.validar_0335('refunds', 'refunds_outside_by_fkey');
select pg_temp.validar_0335('refunds', 'refunds_outside_note_check');
select pg_temp.validar_0335('refunds', 'refunds_chargeback_dispute_id_fkey');
select pg_temp.validar_0335('event_settlements', 'event_settlements_hold_kind_check');
select pg_temp.validar_0335('driver_documents', 'driver_documents_aviso_dias');
select pg_temp.validar_0335('delivery_quotes', 'delivery_quotes_paga');
select pg_temp.validar_0335('delivery_messages', 'delivery_messages_sender_check');
select pg_temp.validar_0335('delivery_messages', 'delivery_messages_body_check');
select pg_temp.validar_0335('delivery_messages', 'delivery_messages_kind_check');
select pg_temp.validar_0335('delivery_messages', 'delivery_messages_sender_kind');
select pg_temp.validar_0335('notifications', 'notifications_sms_status_check');
select pg_temp.validar_0335('phone_messages', 'phone_messages_sms_status_check');
select pg_temp.validar_0335('notif_templates', 'notif_templates_mkt_sms_promo');
commit;
