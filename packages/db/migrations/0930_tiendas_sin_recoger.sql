-- 0930 · 24 dic (TIE-0 · S8; docs/diseno/plan/tiendas-completa.md, decisión FL). Lo ya pagado en una tienda (un encargo cobrado o un plan terminado) que nadie recoge:
--   · retail_settings.keep_days: cuántos días lo guarda la tienda (15, 30, 60 o 90; 30 de fábrica).
--   · apt_espera: al cliente, el día y a los 3 días. biz_sin_recoger: a la tienda, cuando pasan sus días.
--   · money_alerts admite sin_recoger: la cola del equipo, que decide con la tienda. Se amplía desde la definición que tenga la base; si no la reconoce, se detiene.
--   · apartado_para(operación): desde qué día puede recoger algo ya pagado. Corre como su dueño (cobros y planes tienen RLS) y solo dice una fecha: la operación la lee quien pregunta con sus permisos.
-- compatible: una columna con su valor de fábrica, filas nuevas y un tipo más en una lista cerrada; la app anterior no los usa. Idempotente. Nada se borra ni mueve dinero.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table retail_settings add column if not exists keep_days smallint not null default 30;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'retail_settings'::regclass and conname = 'retail_settings_keep_days_check') then
    alter table retail_settings add constraint retail_settings_keep_days_check check (keep_days in (15, 30, 60, 90));
  end if;
end $$;

-- Desde qué día lo puede recoger: la fecha del encargo cobrado, o el día en que terminó de pagar el plan. null = no es de estos: sin pagar, ya devuelto, con el cobro en
-- disputa (o perdido), en envío o cerrado.
create or replace function apartado_para(p_op bigint) returns date language sql stable security definer set search_path = public, pg_temp as $$
  select case when exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status <> 'won') then null
              when exists (select 1 from payments p where p.operation_id = o.id and p.refunded_cents > 0)
               and not exists (select 1 from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents) then null
              else coalesce(
    (select e.fecha from operation_encargos e where e.operation_id = o.id and e.modo = 'pickup'
        and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents)),
    (select (max(l.paid_at) at time zone zona_ciudad(o.city_id))::date from layaway_plans lp join layaway_payments l on l.plan_id = lp.id
      where lp.operation_id = o.id and lp.status = 'paid')) end
    from operations o
   where o.id = p_op and o.kind = 'hold' and o.status = 'confirmed' and o.stage is distinct from 'on_the_way' and coalesce(o.mode, 'pickup') <> 'delivery' $$;
revoke all on function apartado_para(bigint) from public;
grant execute on function apartado_para(bigint) to tolatino_app;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('apt_espera', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Te espera en la tienda","en":"Waiting for you at the store"}',
    '{"es":"{que} Ya está pagado y {negocio} te lo guarda hasta el {hasta}. Si no te lo entregaron, escríbenos en la app.","en":"{que} It is already paid and {negocio} keeps it for you until {hasta}. If you did not get it, write to us in the app."}'),
  ('biz_sin_recoger', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Nadie recogió algo ya pagado","en":"Something paid was never picked up"}',
    '{"es":"{num} ya está pagado y nadie lo recogió en {dias} días. Guárdalo y no lo vendas: el equipo de To''Latino lo decide contigo.","en":"{num} is already paid and nobody picked it up in {dias} days. Keep it and do not sell it: the To''Latino team will decide with you."}')
on conflict (key) do nothing;

do $$
declare
  tipo_nuevo constant text := 'sin_recoger';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'money_alerts'::regclass and conname = 'money_alerts_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'money_alerts_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table money_alerts drop constraint money_alerts_kind_check;
  execute format('alter table money_alerts add constraint %I %s not valid', 'money_alerts_kind_check', ampliada);
  alter table money_alerts validate constraint money_alerts_kind_check;
end $$;
commit;
