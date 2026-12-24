-- 0614 · 24 dic · CIT-3 (docs/diseno/plan/cierre-con-citas.md, reglas 9 y 13) · Cerrar un día con reservas dentro.
--   · plazos_alargar (0597): igual que antes, y además anota en details.plazoAntes el último plazo que se le dijo a la persona, si no había uno anotado. El barrido (lib/cierre-citas.ts ›
--     avisarPlazos) lo compara con el de ahora y avisa una vez por fecha nueva; después lo quita.
--   · «La atiendo igual» vive en details.igual ({ymd, m, causa}): no hace falta columna.
--   · Avisos: al cliente, que su solicitud tiene más tiempo, o que su reserva sigue en pie si el negocio la atiende igual; al negocio, que To'Latino lo cerró por unos días y tiene reservas dentro. El de Doctores es neutro.
--
-- compatible: la misma función con un dato más en details, un índice y filas nuevas de avisos; la app anterior no los lee. Vuelta atrás: la función de 0597. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function plazos_alargar(p_biz text) returns int language plpgsql as $$
declare v_marca text; v_n int;
begin
  if not exists (select 1 from operations o where o.business_id = p_biz and o.status = 'pending' and o.respond_by > clock_timestamp() and o.kind = 'appointment') then return 0; end if;
  select p_biz || ':' || md5(concat_ws('|', b.closed_on, b.temp_closed_until,
           (select string_agg(h::text, ',' order by h.weekday) from business_hours h where h.business_id = b.id and h.module = ''),
           (select string_agg(s::text, ',' order by s.id) from special_hours s where s.business_id = b.id and s.status = 'active' and s.date_to >= current_date - 1)))
    into v_marca from businesses b where b.id = p_biz;
  if v_marca is null or current_setting('tolatino.plazos_horario', true) = v_marca then return 0; end if;
  perform set_config('tolatino.plazos_horario', v_marca, true);
  with q as (
    select o.id, o.scheduled_at, o.sent_at, o.answer_from, o.answer_h,
           greatest(o.sent_at, (select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'changed')) as pide from operations o
     where o.business_id = p_biz and o.status = 'pending' and o.respond_by > clock_timestamp() and o.kind = 'appointment' and coalesce(o.status_detail, '') <> 'seg'
     order by o.id for no key update of o skip locked
  ), x as (
    select q.id, z.vence, z.abre from q cross join lateral plazo_cita(p_biz, q.scheduled_at, q.sent_at, greatest(q.answer_from, q.pide), q.pide, q.answer_h) z
  ), u as (
  update operations o set respond_by = greatest(o.respond_by, x.vence), updated_at = now(),
         details = case when x.vence > o.respond_by and not o.details ? 'plazoAntes' then o.details || jsonb_build_object('plazoAntes', extract(epoch from o.respond_by)::bigint) else o.details end,
         answer_from = case when o.answer_from > clock_timestamp() then greatest(o.answer_from, x.abre) else o.answer_from end
    from x where o.id = x.id and (x.vence > o.respond_by or (o.answer_from > clock_timestamp() and x.abre > o.answer_from)) returning 1
  )
  select count(*)::int into v_n from u;
  return v_n;
end $$;

-- Lo que mira cada minuto el barrido: casi siempre vacío.
create index if not exists operations_plazo_dicho_idx on operations (respond_by) where kind = 'appointment' and status = 'pending' and details ? 'plazoAntes';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_plazo', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu solicitud tiene más tiempo","en":"Your request has more time"}',
    '{"es":"{negocio} cambió su horario. Te contesta tu solicitud del {dia} a las {hora} antes de {hasta}. No tienes que hacer nada.","en":"{negocio} changed its hours. It will answer your {dia} request at {hora} before {hasta}. You do not need to do anything."}'),
  ('sal_cita_plazo', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu solicitud tiene más tiempo","en":"Your request has more time"}',
    '{"es":"Te contestan tu solicitud del {dia} antes de {hasta}. No tienes que hacer nada.","en":"Your {dia} request will be answered before {hasta}. You do not need to do anything."}'),
  ('reserva_sigue', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu {que} sigue en pie","en":"Your {que} still stands"}',
    '{"es":"{negocio} cambió su horario de ese día, pero te atiende igual: tu {que} del {dia} a las {hora} sigue en pie. No tienes que hacer nada.","en":"{negocio} changed its hours for that day but will still see you: your {que} on {dia} at {hora} still stands. You do not need to do anything."}'),
  ('sal_reserva_sigue', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu {que} sigue en pie","en":"Your {que} still stands"}',
    '{"es":"Tu {que} del {dia} a las {hora} sigue en pie. No tienes que hacer nada.","en":"Your {que} on {dia} at {hora} still stands. You do not need to do anything."}'),
  ('biz_cierre_dentro', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Tienes reservas en días que cierras","en":"You have bookings on days you close"}',
    '{"es":"Tu página está cerrada temporalmente y tienes {cuantas} en esos días. Nada se cancela solo: abre Hoy y decide qué hacer con cada una.","en":"Your page is temporarily closed and you have {cuantas} on those days. Nothing is cancelled automatically: open Today and decide what to do with each one."}')
on conflict (key) do nothing;
commit;
