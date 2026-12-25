-- 0707 · 24 dic (MER-0a): el aviso de que el mercado está corrigiendo un pedido que ya había mandado (volvió a pesar, algo no hay o entró un cambio). Como
-- Instacart cuando cambia algo del pedido: la persona sabe que el total que vio ya no vale y que espera el nuevo. Lo manda lib/mercado.ts › corregir, una vez por
-- cada vez que se mandó; el nuevo total llega con los de siempre (merc_pesado o merc_mas).
-- compatible: una plantilla nueva; la app anterior no la usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, title, body) values
  ('merc_corrige', 'tx', null, true, 'sin_push', true, false, null, '{"es":"El mercado está corrigiendo tu pedido","en":"The market is correcting your order"}',
    '{"es":"{negocio} está corrigiendo tu pedido {num}: espera el nuevo total. El de antes ya no vale.","en":"{negocio} is correcting your order {num}: wait for the new total. The previous one no longer applies."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
