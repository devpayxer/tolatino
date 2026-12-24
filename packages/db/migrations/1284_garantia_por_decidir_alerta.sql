-- 1284 · 24 dic · C-11a · Una garantía de mesa que el cliente no acepta y nadie decide: el equipo recibe la alerta «mesa_disputa» faltando 2 días para que se suelte sola.
-- Amplía los tipos de money_alerts desde la definición que tenga la base (misma forma que la 0864). Repetible.
-- compatible: solo admite un valor más; la app anterior no lo escribe.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
do $$
declare
  tipo_nuevo constant text := 'mesa_disputa';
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
