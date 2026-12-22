-- 0525 · 22 dic · Contrato de formas de cobro (previo a CA-7b; docs/diseno/plan/catalogo-abierto.md), 1 de 3. La lista de formas (svc_kind) deja de estar
-- escrita en tres checks (items_svc_kind_check, rehecho 7 veces; service_templates_svc_kind_check, 0484; subcategory_profiles_kinds_ok, 0519) y pasa a UNA
-- tabla: charge_kinds. Agregar una forma es un insert en la migración de cada carril, sin rehacer un check que otro carril también rehace.
--   · Se siembra la unión exacta de hoy: las 35 del catálogo y las 3 que solo guardan sus motores en items (renta, venta, auto: 0092 y 0093), con
--     en_catalogo = false: ni una plantilla ni un perfil las admite, como hasta hoy (lo hace cumplir el disparador de la 0527).
--   · Solo inserción y solo por migraciones: la app no escribe la tabla; una clave no se borra ni se cambia (subcategory_profiles.kinds es un arreglo sin
--     llave foránea: quedaría huérfano) y una forma del catálogo no deja de serlo. El nombre sí se corrige (con lib/cobro/<categoría>.ts a la vez: guardián
--     formaConMotor).
--   · Las llaves de items y service_templates nacen «not valid» (ya valen para cada fila nueva o cambiada); se validan en la 0526, en otra transacción.
--     Los checks viejos siguen puestos hasta la 0527. Las dos llaves van al final: toman el candado de items un instante, sin recorrerla.
-- compatible: solo agrega; la app anterior escribe las mismas claves, que están todas en la tabla.
-- Vuelta atrás: soltar items_svc_kind_fk y service_templates_svc_kind_fk; la tabla puede quedarse (nadie más la lee). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create table if not exists charge_kinds (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]{1,19}$'),
  -- Como catalog_families.name (0519): objeto {es, en}, es de 2 a 40, en hasta 40, ninguna otra clave.
  name        jsonb not null check (jsonb_typeof(name) = 'object' and coalesce(char_length(name->>'es'), 0) between 2 and 40
                and char_length(coalesce(name->>'en', '')) <= 40 and (name - array['es', 'en']) = '{}'::jsonb),
  -- false: solo la guarda su motor en items; ninguna plantilla ni perfil la admite.
  en_catalogo boolean not null default true,
  created_at  timestamptz not null default now()
);

insert into charge_kinds (key, name, en_catalogo) values
  ('fijo', '{"es":"Precio fijo","en":"Fixed price"}', true),
  ('desde', '{"es":"Desde","en":"Starting at"}', true),
  ('cotiza', '{"es":"Cotización","en":"Quote"}', true),
  ('diag', '{"es":"Diagnóstico","en":"Diagnosis"}', true),
  ('lav', '{"es":"Lavado","en":"Wash"}', true),
  ('goma', '{"es":"Por llanta","en":"Per tire"}', true),
  ('insp', '{"es":"Inspección","en":"Inspection"}', true),
  ('grua', '{"es":"Grúa","en":"Tow"}', true),
  ('visita', '{"es":"Visita","en":"Visit"}', true),
  ('hora', '{"es":"Por hora","en":"Hourly"}', true),
  ('area', '{"es":"Por área","en":"By area"}', true),
  ('pres', '{"es":"Presupuesto","en":"Estimate"}', true),
  ('emer', '{"es":"Emergencia","en":"Emergency"}', true),
  ('plan', '{"es":"Plan","en":"Plan"}', true),
  ('cons', '{"es":"Consulta","en":"Consultation"}', true),
  ('tele', '{"es":"Por video","en":"By video"}', true),
  ('walk', '{"es":"Sin cita","en":"Walk-in"}', true),
  ('free', '{"es":"Gratis con seguro","en":"Free with insurance"}', true),
  ('proc', '{"es":"Precio fijo","en":"Fixed price"}', true),
  ('pct', '{"es":"% solo si ganas","en":"% only if you win"}', true),
  ('pack', '{"es":"Paquete","en":"Package"}', true),
  ('unid', '{"es":"Por unidad","en":"Per unit"}', true),
  ('asiento', '{"es":"Por asiento","en":"Per seat"}', true),
  ('priv', '{"es":"Vehículo completo","en":"Whole vehicle"}', true),
  ('caja', '{"es":"Caja o envío","en":"Box or shipping"}', true),
  ('cover', '{"es":"Entrada","en":"Entry"}', true),
  ('lista', '{"es":"Lista","en":"List"}', true),
  ('mesa', '{"es":"Mesa","en":"Table"}', true),
  ('vip', '{"es":"VIP","en":"VIP"}', true),
  ('evento', '{"es":"Noche especial","en":"Special night"}', true),
  ('fecha', '{"es":"Por fecha","en":"By date"}', true),
  ('curso', '{"es":"Curso completo","en":"Full course"}', true),
  ('mes', '{"es":"Por mes","en":"Per month"}', true),
  ('semana', '{"es":"Por semana","en":"Per week"}', true),
  ('clase', '{"es":"Por clase","en":"Per class"}', true),
  ('renta', '{"es":"Renta","en":"Rental"}', false),
  ('venta', '{"es":"Venta","en":"Sale"}', false),
  ('auto', '{"es":"Vehículo","en":"Vehicle"}', false)
on conflict (key) do nothing;

create or replace function charge_kinds_fija() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Una forma de cobro no se borra.' using errcode = 'check_violation';
  end if;
  if new.key <> old.key or (old.en_catalogo and not new.en_catalogo) then
    raise exception 'La clave de una forma de cobro no cambia, ni deja de ser del catálogo.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists charge_kinds_fija on charge_kinds;
create trigger charge_kinds_fija before update or delete on charge_kinds for each row execute function charge_kinds_fija();
revoke insert, update, delete on charge_kinds from tolatino_app;

select tolatino_privilegios();

-- Repetible sin deshacer nada: si la llave ya está (y quizá validada por la 0526), no se toca.
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'service_templates'::regclass and conname = 'service_templates_svc_kind_fk') then
    alter table service_templates add constraint service_templates_svc_kind_fk foreign key (svc_kind) references charge_kinds (key) not valid;
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'items'::regclass and conname = 'items_svc_kind_fk') then
    alter table items add constraint items_svc_kind_fk foreign key (svc_kind) references charge_kinds (key) not valid;
  end if;
end $$;
commit;
