-- 0597 · 23 dic · Hogar H-1b (docs/diseno/plan/plazo-del-negocio.md, regla 9) · Si el negocio cambia su horario o cierra con solicitudes de cita sin contestar, el plazo se alarga.
--   Lo hace la base al confirmar la transacción: cubre a todos los que escriben el horario (el panel, la publicación, el equipo) y ve el horario ya completo, aunque borren y vuelvan a
--   poner las filas.
--   · plazos_alargar: solo citas `pending` y sin vencer, solo hacia adelante y con el mismo tope de plazo_cita. Nunca revive una vencida ni acorta nada. No toca la que espera al
--     paciente («No aceptamos su seguro»). Si el tiempo de respuesta todavía no empezaba a correr, empieza en la apertura nueva.
--   · Cada solicitud, con las horas con que se envió (answer_h), no con las que el negocio tenga ahora; y desde donde corre su plazo: si el cliente la movió, desde que la movió.
--   · No se traba con quien confirma o vence: la solicitud que otro tiene tomada en ese instante se salta (se queda con el plazo que tenía); aquí no se espera ningún candado.
--   · Sin solicitudes pendientes cuesta una lectura de índice por fila cambiada. Con ellas, se calcula una vez por horario (la marca guarda el último que ya se miró en la transacción).
--
-- compatible: dos funciones, tres disparadores y un permiso de lectura de una columna; la app anterior sigue igual. Repetible.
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
         answer_from = case when o.answer_from > clock_timestamp() then greatest(o.answer_from, x.abre) else o.answer_from end
    from x where o.id = x.id and (x.vence > o.respond_by or (o.answer_from > clock_timestamp() and x.abre > o.answer_from)) returning 1
  )
  select count(*)::int into v_n from u;
  return v_n;
end $$;

create or replace function plazos_horario_cambia() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'businesses' then perform plazos_alargar(new.id);
  elsif tg_op = 'DELETE' then perform plazos_alargar(old.business_id);
  else perform plazos_alargar(new.business_id); end if;
  return null;
end $$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'business_hours_plazos') then
    create constraint trigger business_hours_plazos after insert or update or delete on business_hours deferrable initially deferred for each row execute function plazos_horario_cambia();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'special_hours_plazos') then
    create constraint trigger special_hours_plazos after insert or update or delete on special_hours deferrable initially deferred for each row execute function plazos_horario_cambia();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'businesses_plazos') then
    create constraint trigger businesses_plazos after update of closed_on, temp_closed_until on businesses deferrable initially deferred for each row
      when (old.closed_on is distinct from new.closed_on or old.temp_closed_until is distinct from new.temp_closed_until) execute function plazos_horario_cambia();
  end if;
end $$;

-- Analítica mide lo que tarda en contestar desde answer_from (0596): su rol lee esa columna.
comment on column operations.answer_from is 'Desde cuándo corre el tiempo de respuesta del negocio: la hora en que abre, si pidieron con el local cerrado. Nulo: desde sent_at.';
comment on column operations.answer_h is 'Con cuántas horas para contestar se envió la solicitud de cita (plazo_cita.horas). Nulo: las de la política del negocio.';
grant select (answer_from) on operations to tolatino_lectura;

select tolatino_privilegios();
commit;
