-- 1172 · 24 dic · Seguridad · S-65. Apartar en un puesto del mercado también lleva la llave del servidor: su clase en action_keys. (El pedido al por mayor usa la de mercado.)
-- compatible: solo se admite una clase más. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table action_keys drop constraint if exists action_keys_kind_check;
alter table action_keys add constraint action_keys_kind_check check (kind in ('comida', 'mercado', 'apartado', 'pieza', 'renta', 'renta_dia', 'plan', 'mandao', 'viaje', 'viaje_precio', 'fiesta', 'cita', 'noche', 'evento_privado',
  'evento_privado_ok', 'inscripcion', 'devolucion_tx', 'devolucion_pedido', 'devolucion_caso', 'devolucion_tramo', 'cancelar_envio', 'ajuste_rep', 'reclamo_rep', 'patrocinio', 'patrocinio_evento', 'puesto'));
commit;
