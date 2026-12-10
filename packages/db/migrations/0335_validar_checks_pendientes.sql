-- 0335 · E7 (migraciones a escala). Valida los checks y llaves que entraron «not valid» para no recorrer su tabla bajo el candado exclusivo de
-- «add constraint» (0214 media, 0264 follows, 0266 refunds y event_settlements (0318), 0284 driver_documents, 0312 delivery_quotes, 0315
-- delivery_messages, 0320 notifications, phone_messages y notif_templates). Lo nuevo ya los cumplía (la base los exige a cada escritura); lo que ya
-- estaba lo cumple porque cada uno solo ensancha un check anterior o nació con lo de antes en regla (cada migración lo dice).
-- «validate constraint» toma SHARE UPDATE EXCLUSIVE: recorre la tabla SIN frenar lecturas ni escrituras (solo espera a otro alter de la misma tabla);
-- una llave toma además ROW SHARE de la tabla a la que apunta. Con tope (guardián migracionConTope): si choca, falla en segundos y migrar.sh reintenta.
-- Si una fila vieja no lo cumpliera, ese check queda «not valid» como estaba (WARNING en el registro del despliegue, con su nombre) en vez de parar el
-- despliegue: se sigue exigiendo a todo lo que se escribe, como hasta hoy. No se tocan a propósito: operations_nota_sin_numeros (0094) y
-- payments_cobro_hasta_lo_retenido (0148), que solo valen para lo nuevo (lo viejo de antes no los cumple por diseño).
-- compatible: no cambia ninguna definición; la app anterior escribe lo mismo que hoy.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tabla, c.conname
      from pg_constraint c
     where not c.convalidated
       and (c.conrelid::regclass::text, c.conname) in (
             ('media', 'media_owner_kind_check'),
             ('follows', 'follows_fin_ck'),
             ('refunds', 'refunds_outside_by_fkey'), ('refunds', 'refunds_outside_note_check'), ('refunds', 'refunds_chargeback_dispute_id_fkey'),
             ('event_settlements', 'event_settlements_hold_kind_check'),
             ('driver_documents', 'driver_documents_aviso_dias'),
             ('delivery_quotes', 'delivery_quotes_paga'),
             ('delivery_messages', 'delivery_messages_sender_check'), ('delivery_messages', 'delivery_messages_body_check'),
             ('delivery_messages', 'delivery_messages_kind_check'), ('delivery_messages', 'delivery_messages_sender_kind'),
             ('notifications', 'notifications_sms_status_check'), ('phone_messages', 'phone_messages_sms_status_check'),
             ('notif_templates', 'notif_templates_mkt_sms_promo'))
     order by 1, 2
  loop
    begin
      execute format('alter table %s validate constraint %I', r.tabla, r.conname);
    exception when check_violation or foreign_key_violation then
      raise warning '0335: % de % queda «not valid»: una fila de antes no lo cumple (%); se sigue exigiendo a lo nuevo', r.conname, r.tabla, sqlerrm;
    end;
  end loop;
end $$;
commit;
