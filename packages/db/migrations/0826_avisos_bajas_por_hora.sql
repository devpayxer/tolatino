-- 0826 · Seguridad · S-78 · avisos: las bajas y altas (STOP / START) valen por la hora del mensaje.
-- (1) compa_canal_consent.hora: la hora que trae el mensaje (la del evento firmado del proveedor), nunca en el futuro; sin_hora: llegó sin ella. Las filas de antes
--     (hora null, sin_hora false) valen por cuando se anotaron (at). sms_en_baja y compa_canal_en_baja comparan horas: con empate o sin hora, gana STOP.
-- (2) compa_canal_anotar: la única forma en que la app anota un STOP o un START de un mensaje. Con el candado del teléfono: la misma entrada no se anota dos veces, y
--     dice si cambió algo («cambia», «igual», «repetida»): de eso depende la confirmación.
-- (3) compa_outbound: lo que estaba pendiente puede terminar en «baja» (no se intentó), no en «fallo».
-- (4) canal_stop_propia nace en 0 (la manda Telnyx) y su texto dice qué pasa en cada caso. Solo cambia el valor de fábrica: si el equipo guardó uno, vive en
--     platform_config y no se toca.
-- (5) topes_purgar guarda un día las cuentas diarias nuevas (baja_tel, baja_mandao, codigo_baja, codigo_baja_total); codigos_stop_dia, su tope por número.
-- (6) canal_alertas admite «sin_hora» y su aviso al equipo (canal_sin_hora): un STOP o START llegó sin hora que se pueda leer.
-- compatible: columnas nuevas con valor de fábrica; la app anterior sigue insertando sin ellas (valen por at) y las funciones conservan su firma.
-- Vuelta atrás: volver a crear las funciones de 0123, 0142 y 0451 y update config_keys set def = 1 where key = 'canal_stop_propia'. Las columnas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

alter table compa_canal_consent add column if not exists hora timestamptz;
alter table compa_canal_consent add column if not exists sin_hora boolean not null default false;

-- ¿Este teléfono pidió STOP a ese número (To'Latino o un negocio) por ese canal? Un START posterior a ese mismo número la quita.
create or replace function compa_canal_en_baja(p_hash text, p_canal text, p_negocio text) returns boolean language sql stable as $$
  select exists (select 1 from compa_canal_consent s where s.phone_hash = p_hash and s.channel = p_canal and s.business_id is not distinct from p_negocio and s.action = 'stop'
    and not exists (select 1 from compa_canal_consent a where a.phone_hash = p_hash and a.channel = p_canal and a.business_id is not distinct from p_negocio and a.action = 'start'
                      and not a.sin_hora and coalesce(a.hora, a.at) > coalesce(s.hora, s.at)))
$$;
-- ¿Está de baja para los SMS? Un STOP a cualquiera de los números; lo quita un START posterior a ese mismo número o al de To'Latino.
create or replace function sms_en_baja(p_hash text) returns boolean language sql stable as $$
  select exists (select 1 from compa_canal_consent s where s.phone_hash = p_hash and s.channel = 'sms' and s.action = 'stop'
    and not exists (select 1 from compa_canal_consent a where a.phone_hash = p_hash and a.channel = 'sms' and a.action = 'start'
                      and (a.business_id is null or a.business_id is not distinct from s.business_id)
                      and not a.sin_hora and coalesce(a.hora, a.at) > coalesce(s.hora, s.at)))
$$;
create or replace function compa_canal_anotar(p_hash text, p_canal text, p_negocio text, p_accion text, p_via text, p_entrada bigint, p_hora timestamptz) returns text language plpgsql as $$
declare antes boolean; despues boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('compa-baja:' || p_hash, 0));
  if p_entrada is not null and exists (select 1 from compa_canal_consent where phone_hash = p_hash and inbound_id = p_entrada) then return 'repetida'; end if;
  antes := case when p_canal = 'sms' then sms_en_baja(p_hash) else compa_canal_en_baja(p_hash, p_canal, p_negocio) end;
  insert into compa_canal_consent (phone_hash, channel, business_id, action, via, inbound_id, hora, sin_hora)
  values (p_hash, p_canal, p_negocio, p_accion, p_via, p_entrada, least(p_hora, clock_timestamp()), p_hora is null);
  despues := case when p_canal = 'sms' then sms_en_baja(p_hash) else compa_canal_en_baja(p_hash, p_canal, p_negocio) end;
  return case when antes = despues then 'igual' else 'cambia' end;
end $$;

create or replace function compa_outbound_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'compa_outbound es solo de inserción'; end if;
  if tg_op = 'INSERT' then
    new.created_at := now(); new.purged_at := null; new.delivered_at := null;
    if texto_con_secretos(coalesce(new.body, '')) then raise exception 'compa_sin_secretos: la salida no guarda números de tarjeta ni de seguro social'; end if;
    return new;
  end if;
  if (new.inbound_id, new.channel, new.provider, new.number_id, new.to_hash, new.user_id, new.conversation_id, new.business_id, new.city_id, new.kind, new.created_at)
     is distinct from (old.inbound_id, old.channel, old.provider, old.number_id, old.to_hash, old.user_id, old.conversation_id, old.business_id, old.city_id, old.kind, old.created_at) then
    raise exception 'compa_outbound es solo de inserción (solo avanza su estado y la purga)';
  end if;
  if new.body is distinct from old.body and (new.body is not null or new.purged_at is null or old.purged_at is not null) then
    raise exception 'compa_outbound: el texto solo se vacía con la purga';
  end if;
  if old.sms_id is not null and new.sms_id is distinct from old.sms_id then raise exception 'compa_outbound: su SMS no cambia'; end if;
  -- «pendiente» avanza a enviado, falló o baja (nunca se intentó); «enviado», a entregado o falló (el aviso de entrega). Lo decidido no cambia.
  if new.status is distinct from old.status and not ((old.status = 'pendiente' and new.status in ('enviado', 'fallo', 'baja')) or (old.status = 'enviado' and new.status in ('entregado', 'fallo'))) then
    raise exception 'compa_outbound: ese envío ya se decidió';
  end if;
  if new.status = 'entregado' and new.delivered_at is null then new.delivered_at := now(); end if;
  return new;
end $$;

update config_keys set def = 0, unit = '{"es":"1 = la nuestra · 0 = la de Telnyx","en":"1 = ours · 0 = Telnyx''s"}',
  help = '{"es":"A un STOP por SMS se contesta una sola vez. En 0 la manda Telnyx (hay que tenerla encendida en su cuenta) y nosotros no mandamos ninguna. En 1 la mandamos nosotros, en el idioma de la persona y diciendo cómo volver, y hay que apagar la de Telnyx. Un STOP repetido no se contesta. Por WhatsApp la mandamos siempre nosotros. La baja se anota siempre.","en":"An SMS STOP gets a single reply. At 0 Telnyx sends it (it must be turned on in its account) and we send none. At 1 we send it, in the person''s language and saying how to come back, and Telnyx''s must be turned off. A repeated STOP gets no reply. On WhatsApp we always send it. The opt-out is always recorded."}'
 where key = 'canal_stop_propia';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('codigos_stop_dia', 5, 50, 12, '{"es":"códigos al día","en":"codes per day"}', 'avisos', '{"es":"STOP · códigos para entrar a un mismo número al día","en":"STOP · sign-in codes to the same number per day"}',
    '{"es":"Un teléfono que pidió STOP recibe todavía el código que se pide para entrar: hasta 5 al día por cada conexión que lo pide y, entre todas, hasta este número.","en":"A phone that asked for STOP still gets the code requested to sign in: up to 5 a day per connection asking for it and, across all of them, up to this number."}',
    true, null, null, 968)
on conflict (key) do nothing;

alter table canal_alertas drop constraint if exists canal_alertas_kind_check;
alter table canal_alertas add constraint canal_alertas_kind_check check (kind in ('remitentes', 'sin_hora'));
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('canal_sin_hora', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Un mensaje llegó sin hora","en":"A message arrived with no time"}',
    '{"es":"Llegó un {que} por {canal} de un teléfono que termina en {ultimos} sin una hora que se pueda leer. Un STOP vale igual; un START no quita la baja. Míralo en Notificaciones › SMS y WhatsApp.","en":"A {que} arrived by {canal} from a phone ending in {ultimos} with no readable time. A STOP still counts; a START does not lift the opt-out. See it in Notifications › SMS and WhatsApp."}')
on conflict (key) do nothing;

create or replace function topes_purgar() returns integer language plpgsql as $$
declare n integer;
begin
  with x as (delete from rate_counters where scope not in ('corte', 'corte_fallas')
                and window_start < clock_timestamp() - case when scope in ('errores_descartados', 'baja_tel', 'baja_mandao', 'codigo_baja', 'codigo_baja_total') then interval '25 hours'
                                                            when scope = 'ramp_subir' then interval '70 minutes' else interval '10 minutes' end returning 1)
  select count(*) into n from x;
  return n;
end $$;
commit;
