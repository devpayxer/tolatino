-- 0735 · 24 dic · Seguridad · S-87 · La llegada a domicilio y lo que se debe devolver (lib/citas-salidas.ts, lib/citas-flujo.ts, lib/citas-negocio.ts).
--   · refund_dues: lo que se le debe devolver a quien pagó una cita, anotado en la misma transacción que la cancela o la vence, con la llave de su devolución. Una por cita. El barrido
--     la termina, sin límite de días, y la cierra con lo que pasó: hecha, soltada (estaba retenido), fallida (el equipo ya tiene su alerta), banco (lo devolvió una disputa) o nada.
--   · llegue_tope_min y nadie_espera_min (Configuración › Hogar y Auto): hasta cuándo se marca «Llegué» y cuánto se espera antes de «No había nadie».
--   · cita_llego: al cliente, siempre que el negocio marca «Llegué». biz_cita_espera dice ahora las dos salidas del negocio. cita_camino: lo de la franja va en la cola {dev}, que las dos
--     versiones de la app llenan siempre (la anterior, vacía). Los dos textos cambian solo si siguen como venían.
--   · garantia_perdida: las tres razones nuevas en que el negocio no dio la visita devuelven también la visita de garantía. Todavía no las escribe nadie.
--   · help_requests.nadie_at: cuándo dijo el cliente «No ha llegado nadie». Nace vacía.
--
-- compatible: una tabla vacía, una columna que puede ir vacía, dos claves, un aviso nuevo y dos textos que también le sirven a la app anterior; la función acepta lo de antes. Vuelta atrás: todo
-- puede quedarse; los textos se editan en Super Admin › Notificaciones. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists refund_dues (
  operation_id bigint primary key references operations (id),
  idem_key     text not null,                       -- la llave de su única devolución (cx-, cbx- o ayr-)
  reason       text not null,                       -- operations.cancel_reason (lib/cita-razones.ts)
  created_at   timestamptz not null default now(),
  done_at      timestamptz,
  outcome      text check (outcome in ('hecha', 'soltada', 'fallida', 'banco', 'nada')),
  check ((done_at is null) = (outcome is null))
);
create index if not exists refund_dues_abiertas_idx on refund_dues (created_at) where done_at is null;
select tolatino_privilegios();

alter table help_requests add column if not exists nadie_at timestamptz;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('llegue_tope_min', 15, 240, 60, '{"es":"minutos","en":"minutes"}', 'hogar_auto', '{"es":"Visitas · hasta cuándo se marca «Voy en camino» y «Llegué»","en":"Visits · until when “On my way” and “I arrived” can be marked"}',
    '{"es":"Minutos después de que termina la franja. Pasado ese tiempo, el negocio propone otra hora o cancela. Nunca pasa de los minutos en que el cliente puede marcar «No llegó»: si es más alto, manda aquel.","en":"Minutes after the window ends. After that, the business proposes another time or cancels. It never goes past the minutes when the client can mark “They did not come”: if it is higher, that one rules."}', 72),
  ('nadie_espera_min', 0, 30, 10, '{"es":"minutos","en":"minutes"}', 'hogar_auto', '{"es":"Visitas · cuánto se espera antes de «No había nadie»","en":"Visits · how long to wait before “Nobody home”"}',
    '{"es":"Minutos que espera el negocio en la puerta, desde que marcó «Llegué» o desde que empieza la franja, lo que pase después. Se le suma lo que el cliente avisó que va tarde. Con 0 se puede marcar en cuanto empieza la franja.","en":"Minutes the business waits at the door, from marking “I arrived” or from the start of the window, whichever is later. Whatever the client said they are running late is added. With 0 it can be marked as soon as the window starts."}', 73)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_llego', 'tx', null, true, 'sin_push', true, false, 'cliente', true, null, '{"es":"{negocio} dice que llegó","en":"{negocio} says they arrived"}',
    '{"es":"{negocio} marcó que ya está ahí. Si no ha llegado nadie, ábrela y dilo.","en":"{negocio} marked that they are there. If nobody has come, open it and say so."}')
on conflict (key) do nothing;

update notif_templates set body = '{"es":"{negocio} va en camino a tu casa.{dev}","en":"{negocio} is on the way to your home.{dev}"}'
 where key = 'cita_camino' and body->>'es' = '{negocio} va en camino a tu casa. Llega dentro de tu franja.' and body->>'en' = '{negocio} is on the way to your home, within your window.';
update notif_templates set body = '{"es":"{cliente} te espera desde las {hora}. Si no llegas, propónle otra hora o cancela la visita.","en":"{cliente} has been waiting since {hora}. If you cannot make it, propose another time or cancel the visit."}'
 where key = 'biz_cita_espera' and body->>'es' = '{cliente} te espera desde las {hora}. Marca «Llegué» o escríbele ahora.' and body->>'en' = '{cliente} has been waiting since {hora}. Mark “I arrived” or message them now.';

/* Igual que en 0586, con las tres razones nuevas: la licencia no estaba al día, nadie fue, o nadie contestó cómo terminó. */
create or replace function garantia_perdida(op bigint) returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from operations o where o.id = op and o.kind = 'appointment'
    and (o.status = 'declined' or (o.status = 'expired' and o.confirmed_at is null)
         or (o.status = 'cancelled' and (o.cancelled_by in ('business', 'system') or o.cancel_reason in ('no_llego', 'no_atendio', 'alt_no', 'lic_vencida', 'nadie_vino', 'silencio')))))
$$;
commit;
