-- 1051 · 24 dic · Venta de Autos, Va-1f (docs/diseno/plan/venta-autos-completa.md §5 «Por estado, siempre dato»; DG, GU; D9) · Lo que cada estado pide a quien vende carros.
--   Antes: un solo tope del cargo del dealer para todo el país y una tasa máxima escrita en el código.
--   · dealer_rules (scope, topic): 'doc_fee' (tope del cargo por trámite: num si el dealer hace los papeles a mano, alt si los manda por vía electrónica) y 'max_rate' (tasa máxima de
--     una venta a plazos: num para un carro de hasta `years` años, alt para uno más viejo). Manda la fila más reciente sin vencer. SIN FILA = NO SE SABE: el dealer no puede poner
--     cargo nuevo ni subir el suyo (la base tampoco lo deja) y no sale ningún pago de ejemplo; nunca se aplica la regla de otro estado.
--   · dealer_settings.doc_electronic: si el dealer manda los papeles por vía electrónica. Sin decirlo vale el tope de papel, que es el más bajo.
--   · dealer_tope(): el tope de UN negocio, el mismo para la app y para el candado de la base. dealer_doc_fee_cap_cents queda como techo de la app por encima de cualquier estado.
--   · Aviso al equipo: cuando empieza el año y la regla es del anterior, cuando está por vencer o cuando falta.
--   Ningún dato entra por migración: lo pone el equipo con su fuente. La cuenta: apps/web/lib/autos.ts y apps/web/lib/dealer-estado.ts.
--
-- compatible: una tabla y una columna nuevas que la app anterior no lee. El candado es más estricto también con la app anterior: sin la regla del estado nadie sube un cargo; bajar, guardar
--   carros con el cargo que ya había y todo lo demás sigue igual.
-- Vuelta atrás: la app anterior sigue con su tope único; la tabla y la columna pueden quedarse. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists dealer_rules (
  id          bigint generated always as identity primary key,
  scope       text not null check (scope ~ '^[A-Z]{2}$'),
  topic       text not null check (topic in ('doc_fee', 'max_rate')),
  mode        text not null check (mode in ('cap', 'none')),
  num         integer,
  alt         integer,
  years       smallint,
  as_of       date not null,
  expires_on  date not null,
  source      text not null check (char_length(source) between 3 and 160),
  source_url  text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 300)),
  created_by  uuid references users (id),
  created_at  timestamptz not null default now(),
  constraint dealer_rules_vigencia check (expires_on > as_of and expires_on <= as_of + 400),
  constraint dealer_rules_forma check (coalesce(case
    when mode = 'none' then num is null and alt is null and years is null
    when topic = 'doc_fee' then num between 0 and 200000 and alt between 0 and 200000 and num % 100 = 0 and alt % 100 = 0 and years is null
    when topic = 'max_rate' then num between 100 and 10000 and alt between 100 and 10000 and years between 0 and 30 end, false))
);
create index if not exists dealer_rules_vigente_idx on dealer_rules (scope, topic, as_of desc, id desc);
revoke update, delete on dealer_rules from tolatino_app;

alter table dealer_settings add column if not exists doc_electronic boolean;

-- La regla que manda hoy en el estado de una ciudad, o null.
create or replace function dealer_regla(p_city text, p_topic text) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('mode', r.mode, 'num', r.num, 'alt', r.alt, 'years', r.years, 'asOf', r.as_of, 'source', r.source)
    from cities ci join dealer_rules r on r.scope = ci.state and r.topic = p_topic
   where ci.id = p_city and r.as_of <= (now() at time zone ci.timezone)::date and r.expires_on > (now() at time zone ci.timezone)::date
   order by r.as_of desc, r.id desc limit 1
$$;
-- El tope del cargo de un negocio según su estado y cómo hace los papeles. null = su estado no tiene tope, o no se sabe.
create or replace function dealer_tope(p_city text, p_electronic boolean) returns integer language sql stable set search_path = public, pg_temp as $$
  select case when p_electronic then (r->>'alt')::int else least((r->>'num')::int, (r->>'alt')::int) end from dealer_regla(p_city, 'doc_fee') r
$$;

-- El candado de la base: ni el techo de la app ni el tope de su estado. Solo cuando el cargo sube o cambia la forma del trámite: bajar un tope no rompe lo que el barrido todavía no rehízo.
create or replace function autos_tope_cargo() returns trigger language plpgsql as $$
declare techo int := coalesce((select (value #>> '{}')::int from platform_config where key = 'dealer_doc_fee_cap_cents'), 0); suyo int; ciudad text; elec boolean; puesto int;
begin
  if tg_op = 'UPDATE' and new.doc_fee_cents <= old.doc_fee_cents and (to_jsonb(new)->'doc_electronic') is not distinct from (to_jsonb(old)->'doc_electronic') then return new; end if;
  if new.doc_fee_cents > techo then
    raise exception 'El cargo del dealer (%) pasa del techo de la app (%)', new.doc_fee_cents, techo using errcode = 'check_violation';
  end if;
  select b.city_id into ciudad from businesses b where b.id = new.business_id;
  -- Lo que el negocio ya tenía. Un «insert … on conflict do nothing» también pasa por aquí: se mira contra su fila de verdad.
  select s.doc_electronic, s.doc_fee_cents into elec, puesto from dealer_settings s where s.business_id = new.business_id;
  if tg_table_name = 'dealer_settings' then elec := case when tg_op = 'INSERT' then coalesce((to_jsonb(new)->>'doc_electronic')::boolean, elec) else (to_jsonb(new)->>'doc_electronic')::boolean end; end if;
  if new.doc_fee_cents > coalesce(puesto, 0) and dealer_regla(ciudad, 'doc_fee') is null then
    raise exception 'Falta el tope del cargo del dealer de su estado' using errcode = 'check_violation';
  end if;
  suyo := dealer_tope(ciudad, elec);
  if new.doc_fee_cents > suyo then
    raise exception 'El cargo del dealer (%) pasa del tope de su estado (%)', new.doc_fee_cents, suyo using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- El techo de la app deja de ser el tope de un estado: sube a $2,000 donde nadie del equipo lo haya cambiado. Lo que manda es la regla de cada estado, y sin ella el candado de arriba no deja subir ninguno.
update platform_config p set value = '200000'::jsonb, updated_at = now() where p.key = 'dealer_doc_fee_cap_cents' and p.value = '47700'::jsonb
   and not exists (select 1 from audit_entries a where a.action = 'config.cambiar' and a.target_id = 'dealer_doc_fee_cap_cents');
update config_keys set label = '{"es":"Techo del cargo del dealer","en":"Dealer fee ceiling"}'::jsonb, help = '{"es":"Por encima de la regla de cualquier estado: ningún cargo lo pasa. El tope de cada estado se pone en Catálogo › Cargo del dealer.","en":"Above any state’s rule: no fee goes over it. Each state’s cap is set in Catalog › Dealer fee."}'::jsonb where key = 'dealer_doc_fee_cap_cents';

insert into notif_templates (key, grp, pref, sms, title, body) values
  ('dealer_regla_revisar', 'mod', null, false, '{"es":"Revisa una regla del dealer: {estado}","en":"Check a dealer rule: {estado}"}',
    '{"es":"{regla}: {motivo}. Míralo en su fuente y ponlo en Catálogo › Cargo del dealer; la fecha y la fuente quedan anotadas.","en":"{regla}: {motivo}. Check its source and enter it in Catalog › Dealer fee; the date and the source are logged."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
