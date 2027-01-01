-- 1481 · 30 dic (C-8a y C-8b, orden MH) · Catering, chef, barra y camión para un evento: el resto con la tarjeta guardada y los avisos. Plan: docs/diseno/plan/comida-parte-3.md (C2, C6, C7, C20). Motor: apps/web/lib/catering-cobro.ts.
--   · offsession_charges acepta un tipo más, «catering»: el resto (y la propina) de una solicitud. La llave única por objeto y por propósito es la de siempre: nunca dos cobros por lo mismo.
--   · catering_comision: la regla «cat» de Super Admin › Planes.
-- compatible: un tipo más en una lista, una función y avisos nuevos. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

do $$
declare tipo_nuevo constant text := 'catering'; de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'offsession_charges'::regclass and conname = 'offsession_charges_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'offsession_charges_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table offsession_charges drop constraint offsession_charges_kind_check;
  execute format('alter table offsession_charges add constraint %I %s not valid', 'offsession_charges_kind_check', ampliada);
  alter table offsession_charges validate constraint offsession_charges_kind_check;
end $$;

create or replace function catering_comision(p_cents integer) returns integer language sql stable as $$
  select least(p_cents, greatest(0, coalesce((select round(p_cents * r.rate_bp / 10000.0)::int + r.fixed_cents from fee_rules r where r.kind = 'cat' and r.effective_from <= now() and r.voided_at is null order by r.effective_from desc, r.id desc limit 1), 0))) $$;

-- ── Los avisos ── Ninguno lleva la dirección ni las alergias.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, t.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('cat_propuesta', 'enc_cx', '{"es":"Ya tienes la propuesta de {negocio}","en":"{negocio} sent its proposal"}', '{"es":"Para el {dia}: {total} en total. Vale hasta el {hasta}.","en":"For {dia}: {total} total. Good until {hasta}."}'),
    ('cat_otra_fecha', 'enc_cx', '{"es":"{negocio} te propone otra fecha","en":"{negocio} suggests another date"}', '{"es":"Sería el {dia} a las {hora}: {total} en total. Vale hasta el {hasta}.","en":"It would be {dia} at {hora}: {total} total. Good until {hasta}."}'),
    ('cat_no', 'enc_cx', '{"es":"{negocio} no puede hacer tu evento","en":"{negocio} can’t do your event"}', '{"es":"Era para el {dia}. Motivo: {motivo}. No se te cobró nada.","en":"It was for {dia}. Reason: {motivo}. You weren’t charged."}'),
    ('cat_vence', 'enc_cx', '{"es":"Se cerró tu solicitud","en":"Your request closed"}', '{"es":"{que} Era con {negocio} para el {dia}. No se te cobró nada.","en":"{que} It was with {negocio} for {dia}. You weren’t charged."}'),
    ('cat_ok', 'enc_cx', '{"es":"Tu evento está confirmado","en":"Your event is confirmed"}', '{"es":"{negocio}, {dia} a las {hora}. {dinero}","en":"{negocio}, {dia} at {hora}. {dinero}"}'),
    ('cat_cambio', 'enc_cx', '{"es":"{negocio} contestó tu cambio","en":"{negocio} answered your change"}', '{"es":"Quedaría en {total} para {personas} personas, el {dia}. Míralo y acéptalo antes del {hasta}; si no, tu evento sigue igual.","en":"It would be {total} for {personas} guests, on {dia}. Check it and accept before {hasta}; otherwise your event stays the same."}'),
    ('cat_cambio_no', 'enc_cx', '{"es":"{negocio} no puede hacer el cambio","en":"{negocio} can’t make the change"}', '{"es":"Motivo: {motivo}. Tu evento del {dia} sigue igual.","en":"Reason: {motivo}. Your event on {dia} stays the same."}'),
    ('cat_resto_aviso', 'enc_cx', '{"es":"Pronto se cobra lo que falta","en":"Your balance will be charged soon"}', '{"es":"{monto} con tu tarjeta, el {cuando}, por tu evento con {negocio} del {dia}.{gratis}","en":"{monto} to your card, on {cuando}, for your event with {negocio} on {dia}.{gratis}"}'),
    ('cat_resto_ok', 'enc_cx', '{"es":"Tu evento está pagado","en":"Your event is paid"}', '{"es":"Se cobraron {monto}. {negocio} te espera el {dia} a las {hora}.","en":"{monto} was charged. {negocio} is set for {dia} at {hora}."}'),
    ('cat_resto_no', 'enc_cx', '{"es":"Tu tarjeta no pasó","en":"Your card didn’t go through"}', '{"es":"Paga {monto} con otra tarjeta antes del {hasta} para no perder tu evento con {negocio} del {dia}.","en":"Pay {monto} with another card before {hasta} so you don’t lose your event with {negocio} on {dia}."}'),
    ('cat_cancelado', 'enc_cx', '{"es":"Tu evento se canceló","en":"Your event was cancelled"}', '{"es":"Con {negocio}, para el {dia}. {dinero}","en":"With {negocio}, for {dia}. {dinero}"}'),
    ('cat_cancelado_negocio', 'enc_cx', '{"es":"{negocio} canceló tu evento","en":"{negocio} cancelled your event"}', '{"es":"Era para el {dia}. Motivo: {motivo}. {dinero}","en":"It was for {dia}. Reason: {motivo}. {dinero}"}'),
    ('cat_manana', 'enc_cx', '{"es":"Tu evento es mañana","en":"Your event is tomorrow"}', '{"es":"{negocio}, {dia} a las {hora}, para {personas} personas.","en":"{negocio}, {dia} at {hora}, for {personas} guests."}'),
    ('cat_listo', 'enc_cx', '{"es":"¿Cómo estuvo tu evento?","en":"How was your event?"}', '{"es":"Cuéntalo en una reseña de {negocio}. Si quieres, también puedes dejar propina.","en":"Tell others in a review of {negocio}. You can also leave a tip if you like."}'),
    ('biz_cat_pide', 'biz_enc_req', '{"es":"Te piden una propuesta","en":"New proposal request"}', '{"es":"{cliente}: {que} para {personas} personas, el {dia}. Contesta antes del {hasta}.","en":"{cliente}: {que} for {personas} guests, on {dia}. Reply before {hasta}."}'),
    ('biz_cat_ok', 'biz_enc_req', '{"es":"Aceptaron tu propuesta","en":"Your proposal was accepted"}', '{"es":"{cliente}: {que} para {personas} personas, el {dia} a las {hora}.{dinero}","en":"{cliente}: {que} for {personas} guests, on {dia} at {hora}.{dinero}"}'),
    ('biz_cat_cambio', 'biz_enc_req', '{"es":"Te piden un cambio","en":"Change requested"}', '{"es":"{cliente}, evento del {dia}. Míralo y contesta: después del plazo ya no se cambia.","en":"{cliente}, event on {dia}. Check it and reply: after the deadline it can’t change."}'),
    ('biz_cat_cambio_ok', 'biz_enc_req', '{"es":"Aceptaron el cambio","en":"Change accepted"}', '{"es":"{cliente}: ahora son {personas} personas, el {dia} a las {hora}.","en":"{cliente}: now {personas} guests, on {dia} at {hora}."}'),
    ('biz_cat_cambio_no', 'biz_enc_req', '{"es":"El evento sigue como estaba","en":"The event stays as it was"}', '{"es":"{cliente} no aceptó el cambio. Son {personas} personas, el {dia} a las {hora}.","en":"{cliente} didn’t accept the change. It’s {personas} guests, on {dia} at {hora}."}'),
    ('biz_cat_no', 'biz_enc_cx', '{"es":"No aceptaron tu propuesta","en":"Your proposal was declined"}', '{"es":"{cliente}: {que} para el {dia}.","en":"{cliente}: {que} for {dia}."}'),
    ('biz_cat_vence', 'biz_enc_cx', '{"es":"Se cerró una solicitud","en":"A request closed"}', '{"es":"{cliente}: {que} para el {dia}. {porque}","en":"{cliente}: {que} for {dia}. {porque}"}'),
    ('biz_cat_cx', 'biz_enc_cx', '{"es":"Se canceló un evento","en":"An event was cancelled"}', '{"es":"{cliente}: {que} para el {dia}.{dinero}","en":"{cliente}: {que} for {dia}.{dinero}"}'),
    ('biz_cat_resto', 'biz_enc_req', '{"es":"Evento pagado completo","en":"Event paid in full"}', '{"es":"{cliente}: {que} para el {dia} a las {hora}. Ya puedes preparar.{dinero}","en":"{cliente}: {que} for {dia} at {hora}. You can start preparing.{dinero}"}'),
    ('biz_cat_resto_no', 'biz_enc_req', '{"es":"Todavía no pagan lo que falta","en":"The balance isn’t paid yet"}', '{"es":"{cliente}, evento del {dia}. Tiene hasta el {hasta}; si no paga, se cancela y el depósito se queda contigo.","en":"{cliente}, event on {dia}. They have until {hasta}; if they don’t pay, it’s cancelled and you keep the deposit."}'),
    ('biz_cat_manana', 'biz_enc_req', '{"es":"Mañana tienes un evento","en":"You have an event tomorrow"}', '{"es":"{cliente}: {que} para {personas} personas, el {dia} a las {hora}.","en":"{cliente}: {que} for {personas} guests, on {dia} at {hora}."}'),
    ('biz_cat_propina', 'biz_enc_req', '{"es":"Te dejaron propina","en":"You got a tip"}', '{"es":"{cliente}, por el evento del {dia}.{dinero}","en":"{cliente}, for the event on {dia}.{dinero}"}')
  ) v (key, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;
grant execute on function catering_comision(integer) to tolatino_app;
commit;
