-- 1147 · Cambiar el banco de la cuenta de cobro: solo el dueño, con un código a su teléfono y aviso por la campana, la app y el correo (letra VIII, S-72).
-- Y de quién es el dinero de una operación cuando el negocio cambió de dueño.
-- compatible: solo amplía dos listas y suma una plantilla y dos funciones. Idempotente.
begin;
set local lock_timeout = '5s';
create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'no existe %', nombre; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;
do $$ begin
  perform pg_temp.ampliar_check('otp_codes', 'otp_codes_purpose_check', array['bank_change']);
  perform pg_temp.ampliar_check('email_outbox', 'email_outbox_tpl_check', array['bank_change']);
end $$;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('biz_banco_abierto', 'crit', null, false, 'nunca', true, true, '{"es":"Se abrió el cambio de banco de {negocio}","en":"The bank change for {negocio} was opened"}',
   '{"es":"Alguien entró con tu código a cambiar el banco donde recibes tus pagos. Si no fuiste tú, escríbele a Soporte ahora.","en":"Someone used your code to change the bank where you get paid. If it wasn’t you, write to Support now."}')
on conflict (key) do nothing;

-- (2) UNA regla de quién era el dueño en un momento (KB punto 3): lo cobrado, y cada boleto vendido, es de quien era dueño cuando se cobró. La usan los cobros, los viajes y la liquidación.
create or replace function negocio_dueno_al(p_negocio text, p_at timestamptz) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select cuenta_que_queda(coalesce((select o.from_owner from business_owner_changes o where o.business_id = p_negocio and o.at > p_at order by o.at, o.id limit 1), (select b.owner_user_id from businesses b where b.id = p_negocio)))
$$;
-- ¿El dinero de esta operación es de un dueño anterior? Con tarjeta, lo dice la cuenta que la cobró; sin cuenta (efectivo, boletos), quién era el dueño cuando se hizo.
create or replace function operacion_de_dueno_anterior(p_negocio text, p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when x.cta is not null then cuenta_de_dueno_anterior(p_negocio, x.cta)
              else coalesce(negocio_dueno_al(p_negocio, x.at) <> (select cuenta_que_queda(b.owner_user_id) from businesses b where b.id = p_negocio), false) end
    from (select operacion_cuenta_cobro(o.id) as cta, o.sent_at as at from operations o where o.id = p_op and o.business_id = p_negocio) x
$$;
-- ¿Hubo otro dueño, o queda guardada una cuenta de otro? Si no, no hace falta mirar operación por operación.
create or replace function negocio_tuvo_otro_dueno(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from business_owner_changes o where o.business_id = p_negocio) or exists (select 1 from stripe_accounts_past p where p.business_id = p_negocio and p.restored_at is null)
$$;
revoke execute on function negocio_tuvo_otro_dueno(text), negocio_dueno_al(text, timestamptz), operacion_de_dueno_anterior(text, bigint) from public;
grant execute on function negocio_tuvo_otro_dueno(text), negocio_dueno_al(text, timestamptz), operacion_de_dueno_anterior(text, bigint) to tolatino_app;
select tolatino_privilegios();
commit;
