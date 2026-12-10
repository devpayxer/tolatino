-- 0320 · SMS de promoción con interruptor (decisión del fundador, 10 dic): en la apertura NO sale ningún SMS de promoción (campañas, invitaciones a
-- publicar o reclamar un negocio, pedir reseña, recordatorios de la prueba Pro), aunque la persona haya encendido «Novedades de To'Latino». Siguen los
-- SMS que la persona necesita (el código para entrar, lo de su pedido, cita, boleto, reserva, envío, Mandao, puerta y lo crítico). Push, campana y correo
-- de promociones no cambian.
-- · config_keys «sms_promociones» (Configuración › Avisos y canales): 0 = apagados (de fábrica) · 1 = salen. Se cambia en Super Admin › Sistema ›
--   Configuración, con motivo y auditoría (cambiarConfig), como las demás.
-- · notif_templates.sms_promo: la plantilla cuyo SMS es de promoción. La lista vive aquí (una sola fuente); la base impone que todo el grupo «mkt» con
--   SMS lo sea (check), así una campaña nueva por SMS no se cuela sin el interruptor.
-- · sms_promo_cortado(tpl): ¿el SMS de esta plantilla se corta ahora? La pregunta el único camino de los SMS (lib/sms/index.ts): enviarSms no lo encola e
--   intentar no manda lo que ya estaba en la cola. Guardián smsPromoConInterruptor.
-- · notifications / phone_messages: sms_status «sin_promo» (el SMS no salió porque los SMS de promoción están apagados; el aviso sigue en la campana).
-- compatible: columna nueva con valor por omisión (la app anterior nunca la escribe ni la lee), función nueva, clave nueva y checks que solo se ensanchan;
-- los checks (el nuevo de notif_templates y los dos que se ensanchan) entran «not valid» y lo que ya hay los cumple; validarlos queda para un
-- despliegue posterior. La app anterior (vuelta atrás) no pregunta el interruptor: con ella, una
-- promoción por SMS saldría como antes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then return; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  -- «not valid»: sin recorrer la tabla bajo el candado exclusivo (lo que ya hay cumple el check viejo, que es más estrecho; lo nuevo se comprueba igual).
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s not valid', t, nombre, replace(replace(d, ' NOT VALID', ''), 'ARRAY[', 'ARRAY[' || nuevo));
end $$;

-- ── Configuración › Avisos y canales ──
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('sms_promociones', 0, 1, 0, '{"es":"1 = salen · 0 = apagados","en":"1 = sent · 0 = off"}', 'avisos', '{"es":"SMS de promoción","en":"Promotional texts"}',
    '{"es":"Apagado: ningún SMS de promoción sale (campañas de Crecimiento por SMS, invitar a publicar o reclamar un negocio, pedir reseña, recordatorios de la prueba Pro), aunque la persona haya encendido Novedades; lo que ya estaba en la cola tampoco sale. El aviso sigue en la campana y por push. El código para entrar y lo de su pedido, cita, boleto, reserva, envío, Mandao y puerta salen siempre.","en":"Off: no promotional text goes out (Growth campaigns by text, inviting a business to publish or claim its page, asking for a review, Pro trial reminders), even if the person turned on Updates; what was already queued does not go out either. The notice still reaches the bell and push. The sign-in code and anything about their order, appointment, ticket, booking, delivery, Mandao and door always go out."}',
    true, null, null, 967)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- ── Qué plantilla es de promoción por SMS ──
alter table notif_templates add column if not exists sms_promo boolean not null default false;
update notif_templates set sms_promo = true
 where key in ('mkt_campana_sms', 'rec_negocio', 'reclamar_invita', 'resena_pedir', 'pro_d20', 'pro_d25', 'pro_ultimo') and not sms_promo;
update notif_templates set sms_promo = true where grp = 'mkt' and sms and not sms_promo;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'notif_templates_mkt_sms_promo' and conrelid = 'notif_templates'::regclass) then
    alter table notif_templates add constraint notif_templates_mkt_sms_promo check (grp <> 'mkt' or not sms or sms_promo) not valid;
  end if;
end $$;

-- ── ¿Se corta el SMS de esta plantilla? (lo pregunta lib/sms/index.ts: enviarSms e intentar) ──
-- Nunca lanza: si la clave o la tabla fallan, corta solo lo que se sabe promoción (la misma lista + todo «mkt_»), y el código para entrar y lo
-- crítico nunca se cortan (ni aquí ni en lib/sms, que ante un error o un null hace lo mismo con su lista fija).
create or replace function sms_promo_cortado(p_tpl text) returns boolean language plpgsql stable as $$
declare v boolean;
begin
  if p_tpl is null or p_tpl = 'cuenta_codigo' then return false; end if;
  begin
    select coalesce(cfg_int('sms_promociones'), 0) = 0
       and coalesce((select (t.sms_promo or (t.grp = 'mkt' and t.sms)) and t.grp <> 'crit' from notif_templates t where t.key = p_tpl), false) into v;
  exception when others then
    v := p_tpl in ('mkt_campana_sms', 'rec_negocio', 'reclamar_invita', 'resena_pedir', 'pro_d20', 'pro_d25', 'pro_ultimo') or p_tpl like 'mkt\_%';
  end;
  return coalesce(v, false);
end $$;

-- ── El estado del SMS en su aviso ──
do $$ begin perform pg_temp.ampliar_check('notifications', 'notifications_sms_status_check', array['sin_promo']); end $$;
do $$ begin perform pg_temp.ampliar_check('phone_messages', 'phone_messages_sms_status_check', array['sin_promo']); end $$;

commit;
