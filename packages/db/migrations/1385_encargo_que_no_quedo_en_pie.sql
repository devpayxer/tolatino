-- 1385 · 25 dic · Seguridad · S-149 · El aviso de un encargo (o de un pedido al por mayor) que no quedó en pie dice lo mismo a todo el equipo: que no se prepare y que el cliente ya lo sabe.
--   No lleva variables nuevas: sirve igual con el código de antes y con el de después. Lo que alguien haya cambiado a mano en el Super Admin no se toca.
-- compatible: solo cambia el texto de dos plantillas. Vuelta atrás: los textos de la 0544 y la 0557. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update notif_templates set body = '{"es":"El encargo #{num} para el {dia} no quedó en pie: el pago no se completó. No lo prepares: el cliente ya lo sabe y puede hacerlo otra vez.","en":"Special order #{num} for {dia} did not go through: the payment was not completed. Do not prepare it: the client knows and can place it again."}'
  where key = 'biz_enc_tarjeta' and body->>'es' like 'La tarjeta del encargo %';
update notif_templates set body = '{"es":"El pedido {num} para el {dia} no quedó en pie: el pago no se completó. No lo armes: el cliente ya lo sabe y puede hacerlo otra vez.","en":"Order {num} for {dia} did not go through: the payment was not completed. Do not pack it: the client knows and can place it again."}'
  where key = 'biz_may_tarjeta' and body->>'es' like 'La tarjeta del pedido %';

commit;
