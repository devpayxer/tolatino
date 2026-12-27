-- 0721 · 24 dic (C-4a, K1b) · tope_persona (0720) con una sola diferencia: un pedido de Comida ACEPTADO cuenta «por delante» hasta su hora (la programada o, si es «lo antes posible»,
-- la de estar listo). En 0720 todo lo que no tiene hora programada contaba siempre, y un pedido que nadie marca «Entregado» quedaba contando para la persona. Lo que espera respuesta y los
-- demás tipos, igual. Va después de 0720 (una base nueva las corre en orden).
-- compatible: la misma función, con los mismos argumentos y respuestas. Vuelta atrás: volver a correr la definición de 0720. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function tope_persona(p_user uuid, p_biz text, p_kind text, p_con_deposito boolean default false) returns text language plpgsql volatile as $$
declare n record; v_mes text;
begin
  if p_user is null or p_biz is null or p_kind is null then raise exception 'tope_persona: falta la persona, el negocio o el tipo'; end if;
  perform pg_advisory_xact_lock(hashtext('persona:' || p_user::text));

  select count(*) filter (where x.espera and x.aqui) as esp_aqui, count(*) filter (where x.espera) as esp,
         count(*) filter (where x.viva and x.aqui) as viv_aqui, count(*) filter (where x.viva) as viv,
         count(*) filter (where x.dia and x.aqui) as dia_aqui, count(*) filter (where x.dia) as dia
    into n
    from (select y.aqui, y.dia, y.espera, (y.espera or y.status = 'confirmed') and y.futura and y.deposit_cents = 0 as viva
            from (select o.status, o.deposit_cents, o.business_id = p_biz as aqui, o.sent_at > now() - interval '24 hours' as dia, case when p_kind = 'order' and o.status = 'confirmed' then coalesce(coalesce(o.scheduled_at, o.ready_at) > now(), false) else coalesce(o.scheduled_at > now(), true) end as futura,
                         case o.status when 'pending' then coalesce(o.respond_by > now(), true)
                           when 'change_proposed' then coalesce((select max(p.respond_by) from change_proposals p where p.operation_id = o.id and p.status = 'open'), o.respond_by, 'infinity') > now()
                           else false end as espera
                    from operations o
                   where o.user_id = p_user and o.kind = p_kind and not (o.details ?| array['plan', 'emer', 'warr'])
                     and (o.sent_at > now() - interval '24 hours' or o.status in ('pending', 'change_proposed', 'confirmed'))) y) x;

  -- Primero lo que no se arregla cancelando: quien cancela porque se lo dijimos tiene que poder pedir después.
  -- El cupo del mes de un negocio sin Pro (el mes, en la zona de su ciudad). Las mesas no lo gastan.
  select to_char(now() at time zone c.timezone, 'YYYY-MM') into v_mes
    from businesses b join cities c on c.id = b.city_id left join business_stats_cache s on s.business_id = b.id
   where b.id = p_biz and coalesce(s.plan, 'free') <> 'pro' and p_kind <> 'table';
  if v_mes is not null and tope_persona_valor(p_kind, 'cupo_pct') < 100
     and (select count(*) from operations o where o.user_id = p_user and o.business_id = p_biz and o.kind <> 'table' and o.free_quota_month = v_mes)
         >= greatest(1, ceil(cfg_int('free_ops_cap') * tope_persona_valor(p_kind, 'cupo_pct') / 100.0)) then return 'cupo'; end if;
  if n.dia_aqui >= tope_persona_valor(p_kind, 'dia_negocio') then return 'enviadas_negocio'; end if;
  if n.dia >= tope_persona_valor(p_kind, 'dia_total') then return 'enviadas_total'; end if;
  if n.esp_aqui >= tope_persona_valor(p_kind, 'esperando_negocio') then return 'esperando_negocio'; end if;
  if n.esp >= tope_persona_valor(p_kind, 'esperando_total') then return 'esperando_total'; end if;
  if not coalesce(p_con_deposito, false) then
    if n.viv_aqui >= tope_persona_valor(p_kind, 'vivas_negocio') then return 'vivas_negocio'; end if;
    if n.viv >= tope_persona_valor(p_kind, 'vivas_total') then return 'vivas_total'; end if;
  end if;
  return null;
end $$;

select tolatino_privilegios();
commit;
