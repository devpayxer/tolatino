-- 0720 · 23 dic · Hogar H-1b, regla 13 (docs/diseno/plan/plazo-del-negocio.md) · Cuántas solicitudes puede tener una persona: una sola cuenta para todos los tipos de operación.
--   · tope_persona(persona, negocio, tipo, con depósito): nulo = pasa; si no, la regla que se cumplió. Se llama dentro de la transacción que guarda la solicitud, antes de insertar.
--       esperando_negocio, esperando_total: sin contestar y sin vencer (lo que ya venció y el barrido no ha cerrado no cuenta).
--       vivas_negocio, vivas_total: sin contestar o confirmadas que todavía no pasan. Las que llevan depósito no cuentan, y con p_con_deposito no se mira.
--       enviadas_negocio, enviadas_total: enviadas en las últimas 24 horas, en cualquier estado.
--       cupo: la parte de las solicitudes en línea del mes de un negocio sin Pro que puede usar una sola persona (de cualquier tipo menos mesas, que no gastan cupo).
--     Todo lo demás se cuenta dentro del mismo tipo. No cuentan las visitas de un plan, las urgencias aceptadas ni las de garantía (details: plan, emer, warr).
--     Orden de las respuestas: cupo, enviadas, esperando y vivas. Las dos primeras no se liberan cancelando; si se cumplen a la vez que otra, se dicen ellas.
--     Orden de los candados: 1.º el del negocio (lo toma quien llama), 2.º el de la persona (lo toma esta función), 3.º las filas. Nunca al revés. Es plpgsql y volátil a propósito: la cuenta
--     se hace después de tener el candado y ve lo que guardó quien lo soltó.
--   · tope_persona_valor(tipo, regla): el número de Configuración. Si existe tope_<tipo>_<regla>, manda esa; si no, tope_persona_<regla>.
-- El índice: operations_user_idx (user_id, sent_at), que ya existe. La puerta desde la app: apps/web/lib/tope-persona.ts.
--
-- compatible: dos funciones y siete claves nuevas; la app anterior no las lee. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('tope_persona_esperando_negocio', 1, 50, 4, '{"es":"solicitudes","en":"requests"}', 'negocios', '{"es":"Por persona · esperando respuesta en un negocio","en":"Per person · waiting for a reply from one business"}',
    '{"es":"Cuántas citas sin contestar puede tener una persona a la vez en el mismo negocio. Las que ya vencieron no cuentan.","en":"How many unanswered bookings a person can have at once with the same business. Expired ones do not count."}', 73),
  ('tope_persona_esperando_total', 1, 100, 6, '{"es":"solicitudes","en":"requests"}', 'negocios', '{"es":"Por persona · esperando respuesta en total","en":"Per person · waiting for a reply in total"}',
    '{"es":"Lo mismo, sumando todos los negocios.","en":"The same, adding up all businesses."}', 74),
  ('tope_persona_vivas_negocio', 1, 100, 8, '{"es":"citas","en":"bookings"}', 'negocios', '{"es":"Por persona · por delante en un negocio","en":"Per person · upcoming with one business"}',
    '{"es":"Cuántas citas por venir puede tener una persona en el mismo negocio: sin contestar o confirmadas. Las que llevan depósito no cuentan.","en":"How many upcoming bookings a person can have with the same business: unanswered or confirmed. Those with a deposit do not count."}', 75),
  ('tope_persona_vivas_total', 1, 200, 12, '{"es":"citas","en":"bookings"}', 'negocios', '{"es":"Por persona · por delante en total","en":"Per person · upcoming in total"}',
    '{"es":"Lo mismo, sumando todos los negocios.","en":"The same, adding up all businesses."}', 76),
  ('tope_persona_dia_negocio', 1, 100, 8, '{"es":"solicitudes","en":"requests"}', 'negocios', '{"es":"Por persona · enviadas en 24 horas a un negocio","en":"Per person · sent in 24 hours to one business"}',
    '{"es":"Cuántas solicitudes de cita puede enviar una persona al mismo negocio en 24 horas. Cuentan todas, también las canceladas y las vencidas.","en":"How many booking requests a person can send to the same business in 24 hours. All of them count, including cancelled and expired ones."}', 77),
  ('tope_persona_dia_total', 1, 200, 15, '{"es":"solicitudes","en":"requests"}', 'negocios', '{"es":"Por persona · enviadas en 24 horas en total","en":"Per person · sent in 24 hours in total"}',
    '{"es":"Lo mismo, sumando todos los negocios.","en":"The same, adding up all businesses."}', 78),
  ('tope_persona_cupo_pct', 10, 100, 50, '{"es":"%","en":"%"}', 'negocios', '{"es":"Por persona · parte del cupo de un negocio Free","en":"Per person · share of a Free business''s monthly limit"}',
    '{"es":"De las solicitudes en línea que un negocio Free recibe al mes, qué parte puede usar una sola persona. Con 100 no hay límite por persona.","en":"Of the online requests a Free business gets each month, the share one person can use. At 100 there is no per-person limit."}', 79)
on conflict (key) do nothing;

create or replace function tope_persona_valor(p_kind text, p_regla text) returns int language sql stable as $$
  select cfg_int(case when exists (select 1 from config_keys k where k.key = 'tope_' || p_kind || '_' || p_regla) then 'tope_' || p_kind || '_' || p_regla else 'tope_persona_' || p_regla end)
$$;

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
            from (select o.status, o.deposit_cents, o.business_id = p_biz as aqui, o.sent_at > now() - interval '24 hours' as dia, coalesce(o.scheduled_at > now(), true) as futura,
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
