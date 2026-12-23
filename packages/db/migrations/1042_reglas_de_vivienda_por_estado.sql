-- 1042 · 23 dic · Bienes Raíces, Br-2 (docs/diseno/plan/bienes-raices-completa.md §5 «Por estado, siempre dato»; DG) · Lo que cada estado, o una ciudad, pide a quien renta vivienda.
--   Antes: «2 meses de depósito», «la corte de Pennsylvania» y «No Section 8» escritos en el código como si fueran de todo el país.
--   · housing_rules (scope, city_id, topic): 'deposit' (tope en décimas de mes), 'app_fee' (tope en centavos, solo su costo, o prohibida), 'voucher' (rechazarlo está prohibido o no),
--     'eviction' (qué hace falta para sacar a un inquilino, en los dos idiomas) y 'senior' (desde qué edad se admite vivienda para mayores). Manda la fila más reciente sin vencer; la de la
--     ciudad por encima de la del estado. SIN FILA = NO SE SABE: la pantalla dice «revisa el tope de tu estado», no hay solicitud ni cuota de solicitud, y nunca se aplica la de otro estado.
--   · Se corrige con una fila nueva: la que vio la gente queda como estaba. Ningún dato entra por migración: lo pone el equipo con su fuente.
--   La cuenta: apps/web/lib/vivienda-estado.ts.
--
-- compatible: una tabla nueva que la app anterior no lee.
-- Vuelta atrás: la app anterior sigue con lo suyo; la tabla puede quedarse. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists housing_rules (
  id          bigint generated always as identity primary key,
  scope       text not null check (scope ~ '^[A-Z]{2}$'),
  city_id     text references cities (id),
  topic       text not null check (topic in ('deposit', 'app_fee', 'voucher', 'eviction', 'senior')),
  mode        text not null,
  num         integer check (num is null or num >= 0),
  note        jsonb,
  as_of       date not null,
  expires_on  date not null,
  source      text not null check (char_length(source) between 3 and 160),
  source_url  text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 300)),
  created_by  uuid references users (id),
  created_at  timestamptz not null default now(),
  constraint housing_rules_vigencia check (expires_on > as_of and expires_on <= as_of + 400),
  constraint housing_rules_forma check (coalesce(case topic
    when 'deposit' then (mode = 'cap' and num between 5 and 60) or (mode = 'none' and num is null)
    when 'app_fee' then (mode = 'cap' and num between 100 and 50000) or (mode in ('cost', 'banned', 'none') and num is null)
    when 'voucher' then mode in ('must', 'free') and num is null
    when 'eviction' then mode = 'court' and num is null and char_length(note->>'es') between 10 and 300 and char_length(note->>'en') between 10 and 300
    when 'senior' then mode = 'from' and num in (55, 62) end, false))
);
create index if not exists housing_rules_vigente_idx on housing_rules (scope, topic, as_of desc, id desc);
create index if not exists housing_rules_ciudad_idx on housing_rules (city_id) where city_id is not null;
revoke update, delete on housing_rules from tolatino_app;

select tolatino_privilegios();
commit;
