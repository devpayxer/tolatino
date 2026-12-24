-- 0619 · 24 dic · Cierre de Belleza, pieza A (docs/diseno/plan/belleza-cierre.md) · Lo que ya existía cuando el negocio corta algo (cierra un día, apaga un módulo, quita a alguien) se decide una por una.
--   · booking_decisions: una fila por reserva y motivo (clave: la reserva, su hora y lo que la dejó fuera). Nace «por decidir» (what vacío) en la transacción que guarda el cambio; la decisión se guarda
--     y se cumple después por la función de su motor (lib/cierre-citas.ts). Si se corta, la termina el barrido.
--       next_at: cuándo se puede intentar; vacío con error = no se pudo y vuelve a pedir una decisión. done_at: cumplida. can_pay: quien decidió tenía el permiso de Cobros.
--   · business_members.leaving: a quien se quita con citas por decidir. Deja de recibir al momento y sale del equipo cuando no le queda ninguna ({at, by}: cuándo y quién la quitó).
--   · Avisos: al cliente, que otra persona lo atiende y puede cancelar gratis (y el neutro); al negocio, que le quedan reservas por decidir.
--
-- compatible: tabla, columna y filas nuevas; la app anterior no las lee. Vuelta atrás: pueden quedarse. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists booking_decisions (
  id bigint generated always as identity primary key,
  business_id text not null references businesses(id),
  operation_id bigint not null references operations(id),
  clave text not null check (char_length(clave) between 3 and 120),
  tipo text not null check (char_length(tipo) between 2 and 20),
  what text check (what in ('igual', 'cancelar', 'pasar', 'mover')),
  member_id uuid references business_members(id),
  target jsonb,
  reason text check (char_length(reason) <= 200),
  by_user uuid references users(id),
  can_pay boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  done_at timestamptz,
  error jsonb,
  tries int not null default 0,
  next_at timestamptz,
  unique (operation_id, clave),
  check (what is distinct from 'pasar' or member_id is not null),
  check (what is distinct from 'mover' or target is not null)
);
create index if not exists booking_decisions_faltan_idx on booking_decisions (next_at) where done_at is null and next_at is not null;
revoke delete on booking_decisions from tolatino_app;

alter table business_members add column if not exists leaving jsonb;
create index if not exists business_members_saliendo_idx on business_members (business_id) where leaving is not null;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_pasada_libre', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Cambió quién te atiende","en":"Someone else will see you"}',
    '{"es":"{negocio}: {con} se encarga de tu cita del {dia} a las {hora}. Tu hora y tu precio no cambian. Si prefieres, cancela gratis hasta que empiece.","en":"{negocio}: {con} will take care of your {dia} booking at {hora}. Your time and price stay the same. If you prefer, cancel for free until it starts."}'),
  ('sal_cita_pasada_libre', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita tiene un cambio","en":"Your appointment has a change"}',
    '{"es":"Cambió quién te atiende el {dia} a las {hora}. Tu hora no cambia y puedes cancelar gratis hasta que empiece. Detalles en la app.","en":"Someone else will see you on {dia} at {hora}. Your time stays the same and you can cancel for free until it starts. Details in the app."}'),
  ('cita_prop_con', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"{negocio} te propone {alt} con {con} en lugar del {dia} a las {hora}. Contesta antes de las {hasta}; si no, tu cita sigue igual.","en":"{negocio} proposes {alt} with {con} instead of {dia} at {hora}. Reply before {hasta}; otherwise your booking stays the same."}'),
  ('biz_por_decidir', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Tienes reservas por decidir","en":"You have bookings to decide"}',
    '{"es":"Hubo un cambio en tu negocio y quedan {cuantas} por decidir. Nada se cancela solo: abre Hoy y decide qué hacer con cada una.","en":"Something changed in your business and {cuantas} still need a decision. Nothing is cancelled automatically: open Today and decide what to do with each one."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
