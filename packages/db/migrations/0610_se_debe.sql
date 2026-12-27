-- 0610 · S-82 (24 dic) · Lo que se debe devolver, una fila por operación y llave. La escribe quien termina la operación, en su misma transacción (lib/devolucion-sola › seDebe);
--   la salda la app y la cierra solo cuando el dinero volvió de verdad. Nada se borra.
--   · keep_cents: lo que se queda el negocio por la regla aceptada, monto exacto. kinds: solo esos cobros (vacío = todos).
--   · status: open (falta), stuck (Stripe dijo que no: el equipo tiene su alerta), done (no falta nada). told_at: las dos partes ya saben qué pasó con el dinero.
--   · Avisos genéricos para cuando el proceso se cortó antes del aviso de la operación.
-- Idempotente y compatible con la app anterior: solo agrega.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create table if not exists refund_dues (
  id bigint generated always as identity primary key,
  operation_id bigint not null references operations(id),
  idem_key text not null unique check (char_length(idem_key) between 3 and 80),
  keep_cents int not null default 0 check (keep_cents >= 0),
  kinds text[] not null default '{}',
  reason jsonb not null check (reason ? 'es' and reason ? 'en'),
  initiated_by text not null check (initiated_by in ('business', 'policy')),
  actor_id uuid references users(id),
  status text not null default 'open' check (status in ('open', 'stuck', 'done')),
  tries int not null default 0,
  next_at timestamptz not null default now(),
  told_at timestamptz,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists refund_dues_operacion_idx on refund_dues (operation_id);
create index if not exists refund_dues_faltan_idx on refund_dues (next_at) where status <> 'done';
create index if not exists refund_dues_sin_decir_idx on refund_dues (created_at) where told_at is null;
revoke delete on refund_dues from tolatino_app;
insert into notif_templates (key, grp, pref, biz_pref, sms, sms_mode, push, push_private, app, title, body) values
  ('dev_sola', 'tx', null, null, false, 'nunca', true, false, 'cliente', '{"es":"Tu dinero de {num}","en":"Your money for {num}"}', '{"es":"{num} terminó sin hacerse. {dinero}","en":"{num} ended without happening. {dinero}"}'),
  ('biz_dev_sola', 'biz', null, null, false, 'nunca', true, false, 'negocio', '{"es":"El dinero de {num}","en":"The money for {num}"}', '{"es":"{num} terminó sin hacerse.{dinero}","en":"{num} ended without happening.{dinero}"}'),
  ('biz_cita_exp', 'biz', null, 'citas', true, 'sin_push', true, false, 'negocio', '{"es":"Venció una solicitud","en":"A request expired"}', '{"es":"Venció la solicitud de {cliente} para el {dia} a las {hora}: no respondiste a tiempo.{dinero}","en":"The request from {cliente} for {dia} at {hora} expired: you did not reply in time.{dinero}"}'),
  ('biz_cita_alt_fin', 'biz', null, 'citas', true, 'sin_push', true, false, 'negocio', '{"es":"No aceptó la otra hora","en":"The new time was not accepted"}', '{"es":"{cliente} no aceptó la hora que propusiste ({alt}). No hay cita y la hora queda libre.{dinero}","en":"{cliente} did not accept the time you proposed ({alt}). There is no booking and the time is open.{dinero}"}'),
  ('biz_sal_cita_exp', 'biz', null, 'citas', true, 'sin_push', true, true, 'negocio', '{"es":"Venció una solicitud","en":"A request expired"}', '{"es":"Venció una solicitud para el {dia} a las {hora}: no se respondió a tiempo.","en":"A request for {dia} at {hora} expired: it was not answered in time."}'),
  ('biz_sal_cita_alt_fin', 'biz', null, 'citas', true, 'sin_push', true, true, 'negocio', '{"es":"No aceptaron la otra hora","en":"The new time was not accepted"}', '{"es":"No aceptaron la hora que propusiste. La hora queda libre.","en":"The time you proposed was not accepted. The time is open."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
