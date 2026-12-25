-- 1381 · 25 dic · Los avisos del trabajo del día que nacieron sin su parte también llegan a quien lleva «Hoy y pedidos» (y al dueño, como siempre): la mesa que canceló el cliente (1286) y los de pedidos,
--   mayoreo, urgencias y horas que se adelantan. La 1242 los reparte por su parte, pero estos llegaron por otro lado y quedaban solo para el dueño.
--   Siguen solo con el dueño los que dicen montos, y todo lo de cobros, plan, licencias y decisiones de To'Latino.
-- compatible: solo pone la parte donde falta. Vuelta atrás: biz_parte = null en estas (y biz_suyo = false en las de urgencia y adelanto). Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update notif_templates set biz_parte = 'ord' where biz_parte is null and key in (
  'biz_rsv_cx', 'biz_tarde', 'biz_otra_hora_ok', 'biz_cambio_ok', 'biz_rep_no_llega', 'biz_cierre', 'biz_sal_cierre',
  'biz_may_prep', 'biz_may_camino', 'biz_may_tarde', 'biz_may_menos_ok', 'biz_may_menos_no', 'biz_may_tarjeta',
  'biz_adelanto_si', 'biz_adelanto_no', 'biz_em_cx', 'biz_em_no', 'biz_em_tarde', 'biz_em_libre');
-- Son de una cita: si ya la lleva alguien, al dueño y a esa persona.
update notif_templates set biz_suyo = true where key in ('biz_adelanto_si', 'biz_adelanto_no', 'biz_em_cx', 'biz_em_no', 'biz_em_tarde') and not biz_suyo;

commit;
