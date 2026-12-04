-- 0272 · Bloque 9w-5 · Papeles del repartidor independiente (decisión AZ, 3 dic; plan docs/diseno/plan/repartidor-envios-mandao.md §2.2, §5.4 y §5.5).
-- Sin pantallas (el alta del independiente espera diseño: 9w-8; la cola del equipo es de 9w-9). Todo detrás de «reparto.independientes», APAGADO de
-- fábrica. Idempotente; solo expande; nada se borra (estados).
--
-- (1) Interruptor «reparto.independientes» (por ciudad) y Configuración › Repartidor: cuánto se guarda el archivo de un documento que ya no vale, la
--     espera de la decisión adversa (días hábiles) y cada cuánto se renueva la verificación.
-- (2) driver_documents: una fila por archivo (licencia, seguro, registro del vehículo). El archivo vive en el almacén PRIVADO (privado/docs/<uuid>,
--     nunca una dirección pública; se sirve con un enlace firmado de vida corta, solo al dueño y al equipo con permiso). De su contenido solo se guarda la
--     fecha de vencimiento: ni número de licencia ni de póliza. Lo revisa una PERSONA del equipo (dlv:aprobar), nunca su dueño. Un documento nuevo del
--     mismo tipo, al aprobarse, deja el anterior «replaced». Vencido = no vale aunque el barrido no haya pasado (driver_documentos_vigentes mira la fecha
--     de hoy en la ciudad). La purga borra el archivo y deja la fila («purged»).
-- (3) Antecedentes (FCRA): el aviso (driver_background_disclosures, versionado, solo inserción), el consentimiento (driver_background_consents, solo
--     inserción, con fecha y versión) y la verificación (driver_background_checks): NO nace sin un consentimiento de la misma persona, reciente, de la
--     versión vigente y sin usar. Los datos sensibles (SSN, fecha de nacimiento) los escribe la persona en la página del proveedor; aquí solo el estado y
--     los ids del proveedor. «consider» lo decide una persona del equipo (conf:aprobar), nunca una regla. Decisión adversa en dos pasos: aviso previo,
--     espera de N días hábiles que pone la base, aviso final (solo pasada la espera y sin disputa abierta; tras una disputa lo decide una persona de
--     Confianza, nunca el barrido, y el reporte corregido queda como señal en revised_result). Cada cambio de estado pasa por sus funciones.
-- (4) driver_background_events: lo que avisa el proveedor (webhook firmado), SOLO INSERCIÓN e idempotente por (proveedor, id del evento). Sin el cuerpo.
-- (5) Lo que exige ser independiente activo (driver_indep_requisitos, 0268/0269): documentos aprobados y vigentes, antecedentes «clear» vigentes y la
--     cuenta de pagos habilitada. driver_papeles_vigentes(u) (documentos y antecedentes) es la que llama el despacho (9w-4: driver_puede_recibir_indep).
--     driver_indep_al_dia(u) activa a quien ya cumple y PAUSA a quien deja de cumplir por sus papeles (y lo vuelve a activar cuando vuelven a valer).
-- (6) papeles_barrido(): vence documentos y verificaciones, pausa a quien se quedó sin papeles y activa a quien ya cumple todo (el barrido central,
--     cada minuto).
-- compatible: tablas y funciones nuevas que la app anterior no usa; driver_indep_requisitos solo deja pasar a quien cumple TODO (hasta hoy, nadie).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Interruptor y Configuración ════════════════════
insert into feature_flags (key, enabled, scopable, note) values
  ('reparto.independientes', false, true, '9w-5 · Alta del repartidor independiente: subir documentos y pedir la verificación de antecedentes. Apagado de fábrica; por ciudad.')
on conflict (key) do nothing;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('docs_rep_retener_dias', 30, 3650, 90, '{"es":"días","en":"days"}', 'repartidor', '{"es":"Documentos del repartidor · cuánto se guarda el archivo que ya no vale","en":"Driver documents · how long a file that is no longer valid is kept"}',
    '{"es":"Después de reemplazado, rechazado, vencido o de cerrar la cuenta, el archivo se borra del almacenamiento; queda solo el tipo y la fecha. Plazo a confirmar con el abogado.","en":"After it is replaced, rejected, expired or the account is closed, the file is deleted from storage; only its type and date remain. To be confirmed with the lawyer."}',
    true, null, null, 1020),
  ('antecedentes_espera_dias', 5, 30, 7, '{"es":"días hábiles","en":"business days"}', 'repartidor', '{"es":"Antecedentes · espera entre el aviso previo y el final","en":"Background check · wait between the pre-adverse and the final notice"}',
    '{"es":"Los días hábiles que tiene la persona para disputar el reporte antes de la decisión final. Plazo a confirmar con el abogado.","en":"The business days the person has to dispute the report before the final decision. To be confirmed with the lawyer."}',
    true, null, null, 1021),
  ('antecedentes_renovar_dias', 180, 730, 365, '{"es":"días","en":"days"}', 'repartidor', '{"es":"Antecedentes · cada cuánto se renueva la verificación","en":"Background check · how often it is renewed"}',
    '{"es":"Pasado este plazo la verificación vence y la persona da un consentimiento nuevo para renovarla.","en":"After this the check expires and the person gives a new consent to renew it."}',
    true, null, null, 1022)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- ¿Puede esta cuenta del equipo hacer esto? (rol activo con el permiso de la matriz). La base lo mira donde una persona decide (revisar, «consider»).
create or replace function equipo_puede(u uuid, sec text, acc text) returns boolean language sql stable as $$
  select exists (select 1 from staff_members m join role_permissions p on p.role = m.role
                  where m.user_id = u and m.status = 'active' and p.section = sec and p.action = acc and p.allowed)
$$;

-- El día de hoy en la ciudad (los vencimientos son fechas de la ciudad, no de UTC).
create or replace function hoy_en_ciudad(p_city text) returns date language sql stable as $$
  select (now() at time zone coalesce((select c.timezone from cities c where c.id = p_city), 'America/New_York'))::date
$$;

-- N días hábiles (lunes a viernes) después de un momento, en la hora de la ciudad. La espera de la decisión adversa la pone la base con esto.
create or replace function dias_habiles_despues(p_desde timestamptz, n integer, p_city text) returns timestamptz language plpgsql stable as $$
declare tz text := coalesce((select c.timezone from cities c where c.id = p_city), 'America/New_York'); d timestamp := p_desde at time zone tz; k integer := 0;
begin
  if n is null or n < 1 then raise exception 'dias_habiles_despues: n tiene que ser al menos 1'; end if;
  while k < n loop
    d := d + interval '1 day';
    if extract(isodow from d) < 6 then k := k + 1; end if;
  end loop;
  return d at time zone tz;
end $$;

-- ════════════════════ (2) Documentos ════════════════════
create table if not exists driver_documents (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references users (id),
  city_id       text not null references cities (id),
  kind          text not null check (kind in ('license', 'insurance', 'registration')),
  object_key    text check (object_key ~ '^privado/docs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$'),
  content_type  text not null check (content_type in ('image/jpeg', 'application/pdf')),
  bytes         integer not null check (bytes between 1 and 12582912),
  expires_on    date not null,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired', 'replaced', 'purged')),
  reject_code   text check (reject_code in ('ilegible', 'vencido', 'no_coincide', 'incompleto', 'otro_documento')),
  reviewed_by   uuid references users (id),
  reviewed_at   timestamptz,
  replaced_at   timestamptz,
  purged_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint driver_documents_archivo check ((status = 'purged') = (object_key is null) and (status = 'purged') = (purged_at is not null)),
  constraint driver_documents_revisado check (status not in ('approved', 'rejected') or (reviewed_by is not null and reviewed_at is not null)),
  constraint driver_documents_rechazo check ((status = 'rejected') <= (reject_code is not null) and (reject_code is null or status in ('rejected', 'purged'))),
  constraint driver_documents_tipo_archivo check ((content_type = 'application/pdf') = (coalesce(object_key, '.pdf') like '%.pdf') or object_key is null)
);
create unique index if not exists driver_documents_llave on driver_documents (object_key) where object_key is not null;
create unique index if not exists driver_documents_un_pendiente on driver_documents (user_id, kind) where status = 'pending';
create index if not exists driver_documents_persona on driver_documents (user_id, kind, id desc);
create index if not exists driver_documents_vencen on driver_documents (expires_on) where status = 'approved';
create index if not exists driver_documents_por_revisar on driver_documents (city_id, created_at, id) where status = 'pending';
create index if not exists driver_documents_purga on driver_documents (updated_at, id) where status in ('rejected', 'expired', 'replaced');

-- Lo vigente de cada tipo para cada persona: el más nuevo que no fue reemplazado ni purgado (pendiente, aprobado, vencido o rechazado).
create or replace view driver_documents_now as
  select distinct on (d.user_id, d.kind) d.id, d.user_id, d.city_id, d.kind, d.status, d.expires_on, d.reject_code, d.reviewed_at, d.created_at
    from driver_documents d where d.status not in ('replaced', 'purged') order by d.user_id, d.kind, d.id desc;

create or replace function driver_documents_antes() returns trigger language plpgsql as $$
declare ciudad text; hoy date;
begin
  if tg_op = 'DELETE' then raise exception 'driver_documents: nada se borra (status = purged)'; end if;
  if tg_op = 'INSERT' then
    select p.city_id into ciudad from driver_profiles p where p.user_id = new.user_id;
    if ciudad is null then raise exception 'driver_documents: % no es repartidor (sin driver_profiles)', new.user_id; end if;
    if not flag_en_ciudad('reparto.independientes', ciudad) then raise exception 'driver_documents: el alta de independientes está apagada (reparto.independientes)'; end if;
    new.city_id := ciudad;
    hoy := hoy_en_ciudad(ciudad);
    if new.status <> 'pending' or new.reviewed_by is not null or new.reviewed_at is not null or new.reject_code is not null or new.replaced_at is not null or new.purged_at is not null then
      raise exception 'driver_documents: un documento nace pendiente, sin revisar';
    end if;
    if new.object_key is null then raise exception 'driver_documents: un documento nace con su archivo privado'; end if;
    if new.expires_on <= hoy then raise exception 'driver_documents: el documento ya venció'; end if;
    if new.expires_on > hoy + interval '10 years' then raise exception 'driver_documents: la fecha de vencimiento no es válida'; end if;
    -- Uno pendiente por tipo: el pendiente anterior queda reemplazado ANTES de entrar el nuevo (el índice driver_documents_un_pendiente lo exige al insertar).
    update driver_documents set status = 'replaced' where user_id = new.user_id and kind = new.kind and status = 'pending';
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.id, new.user_id, new.city_id, new.kind, new.content_type, new.bytes, new.expires_on, new.created_at)
     is distinct from (old.id, old.user_id, old.city_id, old.kind, old.content_type, old.bytes, old.expires_on, old.created_at) then
    raise exception 'driver_documents: lo subido no se edita (es otro documento)';
  end if;
  if old.status = 'purged' then raise exception 'driver_documents: ya se purgó'; end if;
  if new.object_key is distinct from old.object_key and new.status <> 'purged' then raise exception 'driver_documents: el archivo solo sale al purgar'; end if;
  if new.status is not distinct from old.status then
    if (new.reviewed_by, new.reviewed_at, new.reject_code, new.replaced_at, new.purged_at) is distinct from (old.reviewed_by, old.reviewed_at, old.reject_code, old.replaced_at, old.purged_at) then
      raise exception 'driver_documents: la revisión no se edita';
    end if;
    new.updated_at := old.updated_at;
    return new;
  end if;
  -- Los pasos válidos.
  if not ((old.status = 'pending' and new.status in ('approved', 'rejected', 'replaced'))
       or (old.status = 'approved' and new.status in ('expired', 'replaced', 'purged'))
       or (old.status in ('rejected', 'expired', 'replaced') and new.status = 'purged')
       or (old.status = 'expired' and new.status = 'replaced')
       or (old.status = 'pending' and new.status = 'purged')) then
    raise exception 'driver_documents: paso inválido (% → %)', old.status, new.status;
  end if;
  if new.status in ('approved', 'rejected') then
    -- Lo decide una PERSONA del equipo con permiso, nunca la dueña del documento ni una regla.
    if new.reviewed_by is null or not equipo_puede(new.reviewed_by, 'dlv', 'aprobar') then raise exception 'driver_documents: lo revisa una persona del equipo con permiso'; end if;
    if cuenta_que_queda(new.reviewed_by) = cuenta_que_queda(new.user_id) then raise exception 'driver_documents: nadie revisa su propio documento'; end if;
    if new.status = 'approved' and new.expires_on < hoy_en_ciudad(new.city_id) then raise exception 'driver_documents: el documento ya venció'; end if;
    if new.status = 'approved' then new.reject_code := null; end if;
    new.reviewed_at := now();
  else
    if (new.reviewed_by, new.reject_code) is distinct from (old.reviewed_by, old.reject_code) and new.status <> 'purged' then raise exception 'driver_documents: la revisión no se edita'; end if;
  end if;
  if new.status = 'expired' and new.expires_on >= hoy_en_ciudad(new.city_id) then raise exception 'driver_documents: todavía no vence'; end if;
  if new.status = 'replaced' then new.replaced_at := now(); end if;
  if new.status = 'purged' then
    new.object_key := null; new.purged_at := now();
    if old.status <> 'rejected' then new.reject_code := null; end if;
    if old.status = 'rejected' then new.reject_code := old.reject_code; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists driver_documents_antes on driver_documents;
create trigger driver_documents_antes before insert or update or delete on driver_documents for each row execute function driver_documents_antes();
create or replace function driver_documents_sin_vaciar() returns trigger language plpgsql as $$
begin raise exception 'driver_documents: nada se borra (status = purged)'; end $$;
drop trigger if exists driver_documents_sin_vaciar on driver_documents;
create trigger driver_documents_sin_vaciar before truncate on driver_documents for each statement execute function driver_documents_sin_vaciar();

-- Al aprobarse uno, el aprobado o vencido anterior del mismo tipo queda reemplazado (el pendiente anterior ya lo reemplazó driver_documents_antes al
-- subir el nuevo). Después, la persona se pone al día (driver_indep_al_dia: «solicitando» → «en revisión», o vuelve a activa si estaba en pausa por sus papeles).
create or replace function driver_documents_despues() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    update driver_profiles set indep_status = 'applying', indep_status_reason = null where user_id = new.user_id and indep_status = 'none';
  elsif new.status = 'approved' and old.status = 'pending' then
    update driver_documents set status = 'replaced' where user_id = new.user_id and kind = new.kind and id < new.id and status in ('approved', 'expired');
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then perform driver_indep_al_dia(new.user_id); end if;
  return null;
end $$;

-- ════════════════════ (3) Antecedentes ════════════════════
-- El aviso por separado (FCRA), versionado. SOLO INSERCIÓN: cambiar el texto es una versión nueva, y el consentimiento queda atado a la versión que leyó.
create table if not exists driver_background_disclosures (
  version    text primary key check (version ~ '^[a-z0-9-]{3,40}$'),
  body       jsonb not null check (jsonb_typeof(body) = 'object' and char_length(body->>'es') between 200 and 6000 and char_length(body->>'en') between 200 and 6000),
  created_at timestamptz not null default now()
);
create index if not exists driver_background_disclosures_ultima on driver_background_disclosures (created_at desc);
create or replace function papeles_solo_insercion() returns trigger language plpgsql as $$
begin raise exception '% es solo de inserción', tg_table_name; end $$;
drop trigger if exists driver_background_disclosures_inmutable on driver_background_disclosures;
create trigger driver_background_disclosures_inmutable before update or delete on driver_background_disclosures for each row execute function papeles_solo_insercion();
drop trigger if exists driver_background_disclosures_sin_vaciar on driver_background_disclosures;
create trigger driver_background_disclosures_sin_vaciar before truncate on driver_background_disclosures for each statement execute function papeles_solo_insercion();

-- Borrador del aviso (A-54 lo confirma el abogado: el texto final es una versión nueva, no se edita esta).
insert into driver_background_disclosures (version, body) values ('fcra-2026-12-borrador', jsonb_build_object(
  'es', 'Aviso sobre la verificación de antecedentes. Para repartir como independiente con To''Latino, pedimos a un servicio especializado de verificación (una agencia de informes del consumidor) un informe de antecedentes sobre ti. El informe puede incluir antecedentes penales de los últimos años, el registro de ofensores sexuales y tu historial de manejo, según lo permita la ley. Ese servicio te pide en su propia página los datos que necesita, como tu número de Seguro Social y tu fecha de nacimiento: To''Latino no los ve ni los guarda. To''Latino solo recibe el resultado (aprobado, a revisar o con una decisión adversa) y nunca el contenido del informe. Si algo del informe pudiera impedirte repartir, antes de decidir te mandamos una copia del informe y un resumen de tus derechos según la ley federal de informes de crédito justos (FCRA), y tienes un plazo para corregir o explicar lo que no sea correcto. La verificación se renueva cada año con un consentimiento nuevo. Puedes pedir una copia de este aviso cuando quieras.',
  'en', 'Background check disclosure. To deliver as an independent driver with To''Latino, we ask a specialized background check service (a consumer reporting agency) for a background report about you. The report may include criminal records from recent years, the sex offender registry and your driving record, as the law allows. That service asks you, on its own page, for the information it needs, such as your Social Security number and your date of birth: To''Latino does not see or keep them. To''Latino only receives the result (clear, consider or an adverse decision) and never the content of the report. If something in the report could keep you from delivering, before deciding we send you a copy of the report and a summary of your rights under the federal Fair Credit Reporting Act (FCRA), and you have time to correct or explain anything that is not right. The check is renewed every year with a new consent. You can ask for a copy of this disclosure at any time.'))
on conflict (version) do nothing;

-- El consentimiento: con fecha (la pone la base) y la versión que leyó (la vigente). SOLO INSERCIÓN.
create table if not exists driver_background_consents (
  id                 bigint generated always as identity primary key,
  user_id            uuid not null references users (id),
  city_id            text not null references cities (id),
  disclosure_version text not null references driver_background_disclosures (version),
  accepted_at        timestamptz not null default now()
);
create index if not exists driver_background_consents_persona on driver_background_consents (user_id, id desc);
create index if not exists driver_background_consents_ciudad on driver_background_consents (city_id, accepted_at desc);
create or replace function driver_background_consents_antes() returns trigger language plpgsql as $$
declare ciudad text; vigente text;
begin
  select p.city_id into ciudad from driver_profiles p where p.user_id = new.user_id;
  if ciudad is null then raise exception 'driver_background_consents: % no es repartidor (sin driver_profiles)', new.user_id; end if;
  select d.version into vigente from driver_background_disclosures d order by d.created_at desc, d.version desc limit 1;
  if new.disclosure_version is distinct from vigente then raise exception 'driver_background_consents: el consentimiento es del aviso vigente (%)', vigente; end if;
  new.city_id := ciudad; new.accepted_at := now();
  return new;
end $$;
drop trigger if exists driver_background_consents_antes on driver_background_consents;
create trigger driver_background_consents_antes before insert on driver_background_consents for each row execute function driver_background_consents_antes();
drop trigger if exists driver_background_consents_inmutable on driver_background_consents;
create trigger driver_background_consents_inmutable before update or delete on driver_background_consents for each row execute function papeles_solo_insercion();
drop trigger if exists driver_background_consents_sin_vaciar on driver_background_consents;
create trigger driver_background_consents_sin_vaciar before truncate on driver_background_consents for each statement execute function papeles_solo_insercion();

-- La verificación. Del proveedor solo sus ids y el estado; nunca el SSN, la fecha de nacimiento ni el reporte.
create table if not exists driver_background_checks (
  id                 bigint generated always as identity primary key,
  user_id            uuid not null references users (id),
  city_id            text not null references cities (id),
  consent_id         bigint not null unique references driver_background_consents (id),
  provider           text not null check (provider in ('checkr', 'simulador')),
  candidate_ref      text check (candidate_ref ~ '^[A-Za-z0-9_-]{3,80}$'),
  invitation_ref     text check (invitation_ref ~ '^[A-Za-z0-9_-]{3,80}$'),
  report_ref         text check (report_ref ~ '^[A-Za-z0-9_-]{3,80}$'),
  package            text not null check (package ~ '^[a-z0-9_]{2,60}$'),
  status             text not null default 'invited' check (status in ('invited', 'pending', 'clear', 'consider', 'adverse_pending', 'adverse_final', 'expired', 'cancelled')),
  result             text check (result in ('clear', 'consider')),
  decision           text check (decision in ('approve', 'adverse')),
  decided_by         uuid references users (id),
  decided_at         timestamptz,
  pre_adverse_at     timestamptz,
  adverse_wait_until timestamptz,
  final_adverse_at   timestamptz,
  disputed_at        timestamptz,
  dispute_closed_at  timestamptz,
  revised_result     text check (revised_result in ('clear', 'consider')),
  revised_at         timestamptz,
  completed_at       timestamptz,
  renew_due          date,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint driver_background_checks_clear check (status <> 'clear' or (completed_at is not null and renew_due is not null
                       and (result = 'clear' or (result = 'consider' and decision = 'approve' and decided_by is not null and decided_at is not null)))),
  constraint driver_background_checks_consider check (status not in ('consider', 'adverse_pending', 'adverse_final') or result = 'consider'),
  constraint driver_background_checks_decision check ((decision is null) = (decided_by is null) and (decision is null) = (decided_at is null)),
  constraint driver_background_checks_previo check (status not in ('adverse_pending', 'adverse_final')
                       or (decision = 'adverse' and pre_adverse_at is not null and adverse_wait_until > pre_adverse_at)),
  constraint driver_background_checks_final check ((status = 'adverse_final') = (final_adverse_at is not null) and (final_adverse_at is null or final_adverse_at >= adverse_wait_until)),
  constraint driver_background_checks_revisado check ((revised_result is null) = (revised_at is null) and (revised_result is null or disputed_at is not null))
);
create unique index if not exists driver_background_checks_vivo on driver_background_checks (user_id) where status in ('invited', 'pending', 'consider', 'adverse_pending');
create unique index if not exists driver_background_checks_reporte on driver_background_checks (provider, report_ref) where report_ref is not null;
create unique index if not exists driver_background_checks_invitacion on driver_background_checks (provider, invitation_ref) where invitation_ref is not null;
create index if not exists driver_background_checks_candidato on driver_background_checks (provider, candidate_ref) where candidate_ref is not null;
create index if not exists driver_background_checks_persona on driver_background_checks (user_id, id desc);
create index if not exists driver_background_checks_espera on driver_background_checks (adverse_wait_until) where status = 'adverse_pending';
create index if not exists driver_background_checks_renovar on driver_background_checks (renew_due) where status = 'clear';
create index if not exists driver_background_checks_revisar on driver_background_checks (city_id, updated_at, id) where status in ('consider', 'adverse_pending');
-- Quien sigue en el alta o en pausa (el barrido mira si ya cumple todo: la cuenta de pagos no dispara nada aquí).
create index if not exists driver_profiles_indep_por_activar on driver_profiles (user_id) where indep_status in ('applying', 'review', 'paused');

-- Una verificación vigente: la más nueva de la persona CON RESULTADO (completed_at) está «clear» y no pasó su renovación. Pedir la renovación (una
-- invitada o en curso, sin resultado) no quita la «clear» que sigue al día; un «consider» o una adversa nuevos sí mandan.
create or replace function driver_antecedentes_vigentes(u uuid) returns boolean language sql stable as $$
  select coalesce((select c.status = 'clear' and c.renew_due >= hoy_en_ciudad(c.city_id)
                     from driver_background_checks c where c.user_id = u and c.completed_at is not null order by c.id desc limit 1), false)
$$;

-- El estado lo cambian SOLO estas funciones (marca tl.antecedentes); quién decide «consider» y la adversa, también la marca tl.antecedentes_equipo.
create or replace function driver_background_checks_antes() returns trigger language plpgsql as $$
declare c driver_background_consents; ciudad text; vigente text; quien uuid; equipo boolean := current_setting('tl.antecedentes_equipo', true) is not distinct from '1';
begin
  if tg_op = 'DELETE' then raise exception 'driver_background_checks: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- Consentimiento ANTES de pedir: de la misma persona, de la versión vigente, de los últimos 30 días y sin usar (consent_id es único).
    select * into c from driver_background_consents x where x.id = new.consent_id;
    if c.id is null or c.user_id is distinct from new.user_id then raise exception 'driver_background_checks: sin el consentimiento de esta persona'; end if;
    select d.version into vigente from driver_background_disclosures d order by d.created_at desc, d.version desc limit 1;
    if c.disclosure_version is distinct from vigente then raise exception 'driver_background_checks: el consentimiento es de un aviso que ya no está vigente'; end if;
    if c.accepted_at < now() - interval '30 days' then raise exception 'driver_background_checks: el consentimiento venció (más de 30 días): se pide otra vez'; end if;
    select p.city_id into ciudad from driver_profiles p where p.user_id = new.user_id;
    if ciudad is null then raise exception 'driver_background_checks: % no es repartidor (sin driver_profiles)', new.user_id; end if;
    if not flag_en_ciudad('reparto.independientes', ciudad) then raise exception 'driver_background_checks: el alta de independientes está apagada (reparto.independientes)'; end if;
    -- Orden para no pagar de más (plan §7.2): documentos aprobados y vigentes y la cuenta de pagos habilitada antes de pedir.
    if not driver_documentos_vigentes(new.user_id) then raise exception 'driver_background_checks: primero los documentos aprobados'; end if;
    if not exists (select 1 from driver_stripe_accounts a where a.user_id = new.user_id and a.status = 'enabled' and a.payouts_enabled) then
      raise exception 'driver_background_checks: primero la cuenta de pagos';
    end if;
    if new.status <> 'invited' or new.result is not null or new.decision is not null or new.report_ref is not null or new.pre_adverse_at is not null
       or new.adverse_wait_until is not null or new.final_adverse_at is not null or new.completed_at is not null or new.renew_due is not null or new.disputed_at is not null then
      raise exception 'driver_background_checks: una verificación nace invitada, sin resultado';
    end if;
    new.city_id := ciudad; new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.id, new.user_id, new.city_id, new.consent_id, new.provider, new.package, new.created_at)
     is distinct from (old.id, old.user_id, old.city_id, old.consent_id, old.provider, old.package, old.created_at) then
    raise exception 'driver_background_checks: la persona, el consentimiento y el proveedor no cambian';
  end if;
  -- Los ids del proveedor se escriben una vez.
  if (old.candidate_ref is not null and new.candidate_ref is distinct from old.candidate_ref) or (old.invitation_ref is not null and new.invitation_ref is distinct from old.invitation_ref)
     or (old.report_ref is not null and new.report_ref is distinct from old.report_ref) then
    raise exception 'driver_background_checks: los ids del proveedor se escriben una vez';
  end if;
  if new.status is not distinct from old.status then
    -- Sin cambio de estado: nada de lo decidido ni de sus fechas se toca; solo los ids del proveedor (una vez) y la disputa, por sus funciones.
    if (new.result, new.decision, new.decided_by, new.decided_at, new.pre_adverse_at, new.adverse_wait_until, new.final_adverse_at, new.completed_at, new.renew_due)
       is distinct from (old.result, old.decision, old.decided_by, old.decided_at, old.pre_adverse_at, old.adverse_wait_until, old.final_adverse_at, old.completed_at, old.renew_due) then
      raise exception 'driver_background_checks: lo decidido no se edita (la espera y la renovación las pone la base)';
    end if;
    if (new.disputed_at, new.dispute_closed_at, new.revised_result, new.revised_at) is distinct from (old.disputed_at, old.dispute_closed_at, old.revised_result, old.revised_at)
       and current_setting('tl.antecedentes', true) is distinct from '1' then
      raise exception 'driver_background_checks: la disputa y el reporte corregido los anota el proveedor';
    end if;
    new.updated_at := now();
    return new;
  end if;
  if current_setting('tl.antecedentes', true) is distinct from '1' then raise exception 'driver_background_checks: el estado lo cambian sus funciones'; end if;
  if not ((old.status = 'invited' and new.status in ('pending', 'expired', 'cancelled'))
       or (old.status = 'pending' and new.status in ('clear', 'consider', 'cancelled'))
       or (old.status = 'consider' and new.status in ('clear', 'adverse_pending', 'cancelled'))
       or (old.status = 'adverse_pending' and new.status in ('adverse_final', 'clear', 'cancelled'))
       or (old.status = 'clear' and new.status in ('expired', 'cancelled'))) then
    raise exception 'driver_background_checks: paso inválido (% → %)', old.status, new.status;
  end if;
  -- Con cambio de estado, las fechas y la decisión las pone la base (lo que venga en la fila se ignora), según el paso.
  quien := new.decided_by;
  new.decision := old.decision; new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  new.pre_adverse_at := old.pre_adverse_at; new.adverse_wait_until := old.adverse_wait_until; new.final_adverse_at := old.final_adverse_at;
  new.completed_at := old.completed_at; new.renew_due := old.renew_due;
  new.revised_result := old.revised_result; new.revised_at := old.revised_at;
  if old.result is not null then new.result := old.result; end if;
  if old.status in ('pending', 'invited') and new.status not in ('clear', 'consider') then new.result := old.result; end if;
  -- «consider» lo decide una PERSONA del equipo (conf:aprobar), nunca una regla; y la decisión adversa también.
  if old.status in ('consider', 'adverse_pending') and new.status in ('clear', 'adverse_pending') then
    if not equipo or quien is null or not equipo_puede(quien, 'conf', 'aprobar') or cuenta_que_queda(quien) = cuenta_que_queda(new.user_id) then
      raise exception 'driver_background_checks: «consider» lo decide una persona del equipo de Confianza, nunca una regla';
    end if;
    new.decided_by := quien; new.decided_at := now();
    new.decision := case when new.status = 'clear' then 'approve' else 'adverse' end;
  end if;
  if new.status = 'clear' then
    if old.status = 'pending' and new.result is distinct from 'clear' then raise exception 'driver_background_checks: solo un resultado «clear» del proveedor aprueba solo'; end if;
    new.completed_at := coalesce(old.completed_at, now());
    new.renew_due := hoy_en_ciudad(new.city_id) + coalesce(cfg_int('antecedentes_renovar_dias'), 365);
  end if;
  if new.status = 'consider' then
    if new.result is distinct from 'consider' then raise exception 'driver_background_checks: «consider» viene del proveedor'; end if;
    new.completed_at := now();
  end if;
  if new.status = 'adverse_pending' then
    -- Paso 1: el aviso previo (con la copia del reporte y el resumen de derechos, lo manda el proveedor) y la espera, que pone la base.
    new.pre_adverse_at := now();
    new.adverse_wait_until := dias_habiles_despues(now(), coalesce(cfg_int('antecedentes_espera_dias'), 7), new.city_id);
  end if;
  if new.status = 'adverse_final' then
    -- Paso 2: el aviso final, solo pasada la espera y sin una disputa abierta.
    if old.adverse_wait_until is null or now() < old.adverse_wait_until then raise exception 'driver_background_checks: la espera de la decisión adversa no ha terminado'; end if;
    if old.disputed_at is not null and old.dispute_closed_at is null then raise exception 'driver_background_checks: hay una disputa abierta con el proveedor'; end if;
    -- Tras una disputa el reporte pudo cambiar: el final lo decide una PERSONA de Confianza (antecedentes_decidir), nunca el barrido.
    if old.disputed_at is not null then
      if not equipo or quien is null or not equipo_puede(quien, 'conf', 'aprobar') or cuenta_que_queda(quien) = cuenta_que_queda(new.user_id) then
        raise exception 'driver_background_checks: tras una disputa, la decisión final la toma una persona de Confianza';
      end if;
      new.decided_by := quien; new.decided_at := now();
    end if;
    new.final_adverse_at := now();
  end if;
  if new.status = 'expired' and old.status = 'clear' and old.renew_due >= hoy_en_ciudad(new.city_id) then raise exception 'driver_background_checks: todavía no toca renovar'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists driver_background_checks_antes on driver_background_checks;
create trigger driver_background_checks_antes before insert or update or delete on driver_background_checks for each row execute function driver_background_checks_antes();
drop trigger if exists driver_background_checks_sin_vaciar on driver_background_checks;
create trigger driver_background_checks_sin_vaciar before truncate on driver_background_checks for each statement execute function papeles_solo_insercion();

create or replace function driver_background_checks_despues() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then perform driver_indep_al_dia(new.user_id); end if;
  return null;
end $$;

-- Lo que dice el proveedor (el webhook ya verificado y su evento ya anotado): mueve la verificación. «consider» nunca se aprueba aquí.
create or replace function antecedentes_aplicar(p_check bigint, p_status text, p_result text, p_report text) returns text language plpgsql as $$
declare k driver_background_checks;
begin
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_status not in ('pending', 'clear', 'consider', 'expired', 'cancelled', 'dispute', 'dispute_closed') then raise exception 'antecedentes: estado del proveedor inválido (%)', p_status; end if;
  -- Lo que llegó antes de tiempo NO se anota: se lanza, el webhook contesta 500 y el proveedor lo reintenta (cuando ya se pueda aplicar).
  if p_status = 'dispute' and k.status in ('invited', 'pending') then raise exception 'antecedentes: la disputa llegó antes que el reporte (el proveedor reintenta)'; end if;
  if p_status = 'dispute_closed' and k.disputed_at is null then raise exception 'antecedentes: el cierre de la disputa llegó antes que la disputa (el proveedor reintenta)'; end if;
  -- Fuera de orden: el reporte llegó antes que la invitación completada. Primero en curso y después el resultado, aquí mismo.
  if p_status in ('clear', 'consider') and k.status = 'invited' then
    perform set_config('tl.antecedentes', '1', true);
    update driver_background_checks set status = 'pending' where id = k.id;
    perform set_config('tl.antecedentes', '0', true);
    k.status := 'pending';
  end if;
  -- El reporte corregido tras una disputa: queda la señal (revised_result) para Confianza, que decide; no aprueba ni cierra nada solo.
  if p_status in ('clear', 'consider') and k.disputed_at is not null and k.status in ('consider', 'adverse_pending') then
    perform set_config('tl.antecedentes', '1', true);
    update driver_background_checks set revised_result = p_status, revised_at = now(), report_ref = coalesce(report_ref, p_report) where id = k.id;
    perform set_config('tl.antecedentes', '0', true);
    return 'aplicado';
  end if;
  if p_status = 'clear' and k.status <> 'pending' then return 'ignorado'; end if;            -- un «clear» tardío sobre un «consider» no lo aprueba
  if p_status = 'consider' and k.status <> 'pending' then return 'ignorado'; end if;
  if p_status = 'pending' and k.status <> 'invited' then return 'ignorado'; end if;
  if p_status = 'expired' and k.status <> 'invited' then return 'ignorado'; end if;
  if p_status = 'cancelled' and k.status not in ('invited', 'pending') then return 'ignorado'; end if;
  perform set_config('tl.antecedentes', '1', true);
  if p_status = 'dispute' then
    update driver_background_checks set disputed_at = coalesce(disputed_at, now()), dispute_closed_at = null where id = k.id;
  elsif p_status = 'dispute_closed' then
    update driver_background_checks set dispute_closed_at = now() where id = k.id and disputed_at is not null;
  else
    update driver_background_checks set status = p_status, result = coalesce(p_result, result), report_ref = coalesce(report_ref, p_report) where id = k.id;
  end if;
  perform set_config('tl.antecedentes', '0', true);
  return 'aplicado';
end $$;

-- La decisión de una persona del equipo sobre un «consider»: aprobar o empezar la decisión adversa (paso 1). Tras una disputa (el reporte pudo cambiar:
-- revised_result), aprobar o mandar el aviso final (paso 2, pasada la espera y con la disputa cerrada; el trigger lo vuelve a exigir).
create or replace function antecedentes_decidir(p_check bigint, p_staff uuid, p_decision text) returns text language plpgsql as $$
declare k driver_background_checks; a text;
begin
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_decision not in ('approve', 'adverse', 'adverse_final') then raise exception 'antecedentes: decisión inválida'; end if;
  if p_decision = 'adverse' and k.status <> 'consider' then raise exception 'antecedentes: la decisión adversa empieza sobre un «consider»'; end if;
  if p_decision = 'approve' and k.status not in ('consider', 'adverse_pending') then raise exception 'antecedentes: solo se aprueba un «consider» (o tras la disputa)'; end if;
  if p_decision = 'adverse_final' and (k.status <> 'adverse_pending' or k.disputed_at is null) then
    raise exception 'antecedentes: el aviso final lo decide el equipo solo tras una disputa (sin disputa lo manda el barrido)';
  end if;
  a := case p_decision when 'approve' then 'clear' when 'adverse' then 'adverse_pending' else 'adverse_final' end;
  perform set_config('tl.antecedentes', '1', true);
  perform set_config('tl.antecedentes_equipo', '1', true);
  update driver_background_checks set status = a, decided_by = p_staff where id = k.id;
  perform set_config('tl.antecedentes_equipo', '0', true);
  perform set_config('tl.antecedentes', '0', true);
  return a;
end $$;

-- Paso 2 de la decisión adversa: el aviso final (el barrido, pasada la espera y SIN disputa; el trigger lo vuelve a exigir). Con una disputa, nunca:
-- lo decide una persona de Confianza (antecedentes_decidir).
create or replace function antecedentes_adversa_final(p_check bigint) returns text language plpgsql as $$
begin
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'adverse_final' where id = p_check and status = 'adverse_pending' and disputed_at is null;
  perform set_config('tl.antecedentes', '0', true);
  return (select status from driver_background_checks where id = p_check);
end $$;

-- La verificación que se cancela (el equipo la retira, o el proveedor no pudo crearla).
create or replace function antecedentes_cancelar(p_check bigint) returns text language plpgsql as $$
begin
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = p_check and status in ('invited', 'pending', 'consider', 'adverse_pending', 'clear');
  perform set_config('tl.antecedentes', '0', true);
  return (select status from driver_background_checks where id = p_check);
end $$;

-- ════════════════════ (4) Eventos del proveedor ════════════════════
create table if not exists driver_background_events (
  id          bigint generated always as identity primary key,
  provider    text not null check (provider in ('checkr', 'simulador')),
  event_id    text not null check (event_id ~ '^[A-Za-z0-9_-]{3,100}$'),
  event_type  text not null check (event_type ~ '^[a-z_]{2,30}\.[a-z_]{2,40}$'),
  check_id    bigint references driver_background_checks (id),
  city_id     text references cities (id),
  object_ref  text check (object_ref ~ '^[A-Za-z0-9_-]{3,80}$'),
  outcome     text not null check (outcome in ('aplicado', 'ignorado', 'sin_verificacion')),
  received_at timestamptz not null default now(),
  constraint driver_background_events_ciudad check ((check_id is null) = (city_id is null))
);
create unique index if not exists driver_background_events_una_vez on driver_background_events (provider, event_id);
create index if not exists driver_background_events_verificacion on driver_background_events (check_id, id) where check_id is not null;
create index if not exists driver_background_events_dia on driver_background_events (received_at);
drop trigger if exists driver_background_events_inmutable on driver_background_events;
create trigger driver_background_events_inmutable before update or delete on driver_background_events for each row execute function papeles_solo_insercion();
drop trigger if exists driver_background_events_sin_vaciar on driver_background_events;
create trigger driver_background_events_sin_vaciar before truncate on driver_background_events for each statement execute function papeles_solo_insercion();

-- ════════════════════ (5) Lo que exige ser independiente activo ════════════════════
-- Licencia, seguro y registro del vehículo aprobados y vigentes HOY (en la ciudad), aunque el barrido no haya pasado.
create or replace function driver_documentos_vigentes(u uuid) returns boolean language sql stable as $$
  select count(distinct d.kind) = 3 from driver_documents d
   where d.user_id = u and d.status = 'approved' and d.kind in ('license', 'insurance', 'registration') and d.expires_on >= hoy_en_ciudad(d.city_id)
$$;
-- Los papeles del independiente: documentos y antecedentes vigentes. La llama el despacho (9w-4, driver_puede_recibir_indep).
create or replace function driver_papeles_vigentes(u uuid) returns boolean language sql stable as $$
  select driver_documentos_vigentes(u) and driver_antecedentes_vigentes(u)
$$;
-- Lo primero que le falta (para decírselo a la persona y para pausarla con su motivo): papeles:<tipo>, antecedentes o pagos; null si nada.
create or replace function driver_papeles_falta(u uuid) returns text language sql stable as $$
  select coalesce(
    (select 'papeles:' || k from unnest(array['license', 'insurance', 'registration']) with ordinality t(k, n)
      where not exists (select 1 from driver_documents d where d.user_id = u and d.kind = t.k and d.status = 'approved' and d.expires_on >= hoy_en_ciudad(d.city_id))
      order by t.n limit 1),
    case when not driver_antecedentes_vigentes(u) then 'antecedentes' end,
    case when not exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused) then 'pagos' end)
$$;
create or replace function driver_indep_requisitos(u uuid) returns boolean language sql stable as $$
  select driver_papeles_vigentes(u)
     and exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused)
$$;

-- Pone al día a la persona: «solicitando» → «en revisión» cuando subió los tres; activa a quien ya cumple todo; PAUSA a quien deja de cumplir por sus
-- papeles (con el motivo papeles:<tipo> o antecedentes) y la vuelve a activar cuando vuelven a valer. Una suspensión o un baneo no se tocan nunca.
create or replace function driver_indep_al_dia(u uuid) returns text language plpgsql as $$
declare p driver_profiles; falta text;
begin
  select * into p from driver_profiles where user_id = u for update;
  if p.user_id is null or p.indep_status in ('none', 'suspended', 'ended') then return p.indep_status; end if;
  falta := driver_papeles_falta(u);
  if falta is null then
    if p.indep_status in ('applying', 'review') or (p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)') then
      update driver_profiles set indep_status = 'active', indep_status_reason = null where user_id = u;
      return 'active';
    end if;
  elsif p.indep_status = 'active' and falta ~ '^(papeles:|antecedentes$)' then
    update driver_profiles set indep_status = 'paused', indep_status_reason = falta where user_id = u;
    return 'paused';
  elsif p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)' and falta ~ '^(papeles:|antecedentes$)' and p.indep_status_reason is distinct from falta then
    update driver_profiles set indep_status_reason = falta where user_id = u;
  elsif p.indep_status = 'applying' and (select count(distinct d.kind) from driver_documents d
                                          where d.user_id = u and d.status in ('pending', 'approved') and d.expires_on >= hoy_en_ciudad(d.city_id)) = 3 then
    update driver_profiles set indep_status = 'review' where user_id = u;
    return 'review';
  end if;
  return p.indep_status;
end $$;

drop trigger if exists driver_documents_despues on driver_documents;
create trigger driver_documents_despues after insert or update of status on driver_documents for each row execute function driver_documents_despues();
drop trigger if exists driver_background_checks_despues on driver_background_checks;
create trigger driver_background_checks_despues after update of status on driver_background_checks for each row execute function driver_background_checks_despues();

-- ════════════════════ (6) El barrido ════════════════════
-- Vence lo aprobado cuya fecha pasó (en la ciudad), vence las verificaciones que tocaba renovar y pone al día (pausa) a cada persona afectada.
-- Por tandas (lim): lo que quede, la vuelta siguiente.
create or replace function papeles_barrido(lim integer default 500) returns jsonb language plpgsql as $$
declare nd integer; nc integer; np integer := 0; u uuid; act uuid[] := '{}';
begin
  with v as (select d.id from driver_documents d where d.status = 'approved' and d.expires_on < hoy_en_ciudad(d.city_id)
              order by d.expires_on, d.id limit lim for update skip locked),
       x as (update driver_documents d set status = 'expired' from v where d.id = v.id returning 1)
  select count(*) into nd from x;
  perform set_config('tl.antecedentes', '1', true);
  with v as (select c.id from driver_background_checks c where c.status = 'clear' and c.renew_due < hoy_en_ciudad(c.city_id)
              order by c.renew_due, c.id limit lim for update skip locked),
       x as (update driver_background_checks c set status = 'expired' from v where c.id = v.id returning 1)
  select count(*) into nc from x;
  perform set_config('tl.antecedentes', '0', true);
  -- Quien quedó activo sin papeles sin pasar por arriba (p. ej. una verificación cancelada): también se pausa.
  for u in select p.user_id from driver_profiles p where p.indep_status = 'active' and not driver_papeles_vigentes(p.user_id) limit lim loop
    perform driver_indep_al_dia(u); np := np + 1;
  end loop;
  -- Quien ya cumple todo y sigue en el alta o en pausa por sus papeles (lo último en arreglarse fue la cuenta de pagos, que no dispara nada aquí): se
  -- activa. Índice driver_profiles_indep_por_activar; a quien activa lo devuelve para su aviso.
  for u in select p.user_id from driver_profiles p
            where (p.indep_status in ('applying', 'review') or (p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)'))
              and driver_indep_requisitos(p.user_id) limit lim loop
    if driver_indep_al_dia(u) = 'active' then act := act || u; end if;
  end loop;
  return jsonb_build_object('documentos', nd, 'verificaciones', nc, 'pausados', np, 'activados', to_jsonb(act));
end $$;

-- ════════════════════ Avisos al repartidor ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_doc_vence', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Tu {doc} vence pronto","en":"Your {doc} expires soon"}',
    '{"es":"Tu {doc} vence el {fecha}. Sube el nuevo en la app para seguir recibiendo pedidos de To''Latino.","en":"Your {doc} expires on {fecha_en}. Upload the new one in the app to keep receiving To''Latino orders."}'),
  ('drv_doc_vencido', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Tu {doc} venció","en":"Your {doc} expired"}',
    '{"es":"Tu {doc} venció: súbelo para volver a recibir pedidos de To''Latino.","en":"Your {doc} expired: upload it to receive To''Latino orders again."}'),
  ('drv_doc_revisado', 'tx', null, false, 'nunca', true, true, 'delivery', null, '{"es":"Revisamos tu {doc}","en":"We reviewed your {doc}"}',
    '{"es":"{resultado}","en":"{resultado}"}'),
  ('drv_indep_activo', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Ya puedes recibir pedidos de To''Latino","en":"You can now receive To''Latino orders"}',
    '{"es":"Tus papeles están al día. Prende «Pedidos independientes» en la app cuando quieras empezar.","en":"Your documents are up to date. Turn on «Independent orders» in the app whenever you want to start."}'),
  ('drv_antecedentes_aviso', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Sobre tu verificación de antecedentes","en":"About your background check"}',
    '{"es":"Te mandamos un aviso sobre tu verificación de antecedentes, con una copia del informe y tus derechos. Revisa tu correo.","en":"We sent you a notice about your background check, with a copy of the report and your rights. Check your email."}')
on conflict (key) do nothing;

commit;
