-- 1510 · 31 dic 2026 · C-7a y C-4b (docs/diseno/plan/comida-parte-4.md, pantallas 14 a 16). El aviso al negocio cuando el equipo le quita un ajuste mal puesto (envío por distancia o tope de la cocina).
-- compatible: una plantilla nueva. Vuelta atrás: nada que deshacer. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('biz_ajuste_equipo', 'biz', 'biz_enc_cx', '{"es":"To’Latino quitó un ajuste de tus pedidos","en":"To’Latino removed one of your order settings"}', '{"es":"{ajuste}. Motivo: {motivo}. Puedes volver a ponerlo en tu panel.","en":"{ajuste_en}. Reason: {motivo}. You can set it again in your panel."}')
  ) v(key, grp, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
