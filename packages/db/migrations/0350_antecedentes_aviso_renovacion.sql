-- 0350 · Encargo W1 (9w-10; LAUNCH «Aviso de renovación de antecedentes»): la verificación de antecedentes avisa ANTES de vencer, como los documentos.
-- · driver_background_checks.aviso_dias: el último tramo avisado de la renovación (30 o 7 días antes de renew_due; 0 = ya venció). Lo escribe el barrido
--   (lib/repartidor-papeles.ts › avisosRenovacion) después de avisar; no es «lo decidido»: driver_background_checks_antes solo vigila lo decidido, las
--   fechas y los ids del proveedor, y deja pasar esta marca (sin cambio de estado).
-- · Dos plantillas ES/EN: drv_bgc_renueva (a 30 y 7 días: pide la nueva desde la app, con consentimiento nuevo) y drv_bgc_vencida (venció: sin ella
--   no recibe pedidos de To'Latino).
-- · Un índice que cubre la calificación a la vista de quien recibe (rated_driver + stars): el promedio sale solo del índice (1M+). La búsqueda de lo que
--   vence en 30 días ya la sirve driver_background_checks_renovar (0272, renew_due donde status = 'clear').
-- compatible: columna nueva nullable, check que solo restringe la columna nueva, plantillas nuevas; la app anterior no la lee ni la escribe.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table driver_background_checks add column if not exists aviso_dias smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'driver_background_checks_aviso_dias') then
    alter table driver_background_checks add constraint driver_background_checks_aviso_dias check (aviso_dias is null or aviso_dias in (0, 7, 30)) not valid;
  end if;
end $$;
create index if not exists mandao_orders_calif on mandao_orders (rated_driver) include (stars) where rated_driver is not null and stars is not null;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_bgc_renueva', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Renueva tu verificación de antecedentes","en":"Renew your background check"}',
    '{"es":"Tu verificación de antecedentes se renueva antes del {fecha}. Pide la nueva en la app para seguir recibiendo pedidos de To''Latino.","en":"Your background check renews before {fecha_en}. Request the new one in the app to keep receiving To''Latino orders."}'),
  ('drv_bgc_vencida', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Tu verificación de antecedentes venció","en":"Your background check expired"}',
    '{"es":"Tu verificación de antecedentes venció: pide una nueva en la app para volver a recibir pedidos de To''Latino.","en":"Your background check expired: request a new one in the app to receive To''Latino orders again."}')
on conflict (key) do nothing;

commit;
