-- 0561 · 22 dic (A-1, Pedidos sin callejón). Plan: docs/diseno/plan/a1-pedidos-sin-callejon.md. Los avisos y la alerta de un pedido con envío que no llega
-- (comida, mercado y tienda), con la forma de los de encargos (0554):
--   · dlv_no_entregado: al cliente, con el motivo y lo que pasó con su dinero.
--   · biz_dlv_camino: al negocio, una vez, cuando su pedido sigue «En camino» pasado el plazo.
--   · cx_equipo y biz_cx_equipo: el equipo de To'Latino canceló el pedido; uno al cliente y otro al negocio (cada plantilla va a una sola app).
--   {num} ya trae su forma (#1051, M-…, A-…). Ninguno lleva la dirección ni el código.
--   · money_alerts admite entrega_stuck: sigue «En camino» mucho después. Se amplía desde la definición que tenga la base, sin reescribir la lista; si no la
--     reconoce, se detiene sin cambiar nada.
-- compatible: filas nuevas y un tipo más en una lista cerrada (los de antes siguen valiendo); la app anterior no los usa. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('dlv_no_entregado', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu pedido no se entregó","en":"Your order was not delivered"}',
    '{"es":"{negocio} marcó que tu pedido {num} no se entregó: {motivo}.{dinero} Si no estás de acuerdo, abre tu pedido y pide ayuda.","en":"{negocio} marked your order {num} as not delivered: {motivo}.{dinero} If you disagree, open your order and ask for help."}'),
  ('biz_dlv_camino', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Un pedido sigue en camino","en":"An order is still on its way"}',
    '{"es":"El pedido {num} salió hace {tiempo} y sigue «En camino». Si llegó, márcalo «Entregado»; si no, toca «No se pudo entregar».","en":"Order {num} left {tiempo} ago and is still “On the way”. If it arrived, mark it “Delivered”; if not, tap “Could not deliver”."}'),
  ('cx_equipo', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu pedido se canceló","en":"Your order was cancelled"}',
    '{"es":"El equipo de To''Latino canceló tu pedido {num} de {negocio}: {motivo}.{dinero}","en":"The To''Latino team cancelled your order {num} from {negocio}: {motivo}.{dinero}"}'),
  ('biz_cx_equipo', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"To''Latino canceló un pedido","en":"To''Latino cancelled an order"}',
    '{"es":"El equipo de To''Latino canceló el pedido {num}: {motivo}.{dinero} No lo prepares ni lo mandes.","en":"The To''Latino team cancelled order {num}: {motivo}.{dinero} Do not prepare or send it."}')
on conflict (key) do nothing;

do $$
declare
  tipo_nuevo constant text := 'entrega_stuck';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'money_alerts'::regclass and conname = 'money_alerts_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'money_alerts_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table money_alerts drop constraint money_alerts_kind_check;
  execute format('alter table money_alerts add constraint %I %s not valid', 'money_alerts_kind_check', ampliada);
  alter table money_alerts validate constraint money_alerts_kind_check;
end $$;
commit;
