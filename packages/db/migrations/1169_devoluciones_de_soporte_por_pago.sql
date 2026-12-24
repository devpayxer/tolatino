-- 1169 · Las devoluciones de Soporte que siguen en camino, por su pago: la fusión de cuentas pregunta si a una persona se le debe una (lib/datos/fusion-dinero.ts).
create index if not exists support_refunds_en_camino_idx on support_refunds (payment_id) where status = 'pending';
