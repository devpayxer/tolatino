-- 1528 · 2 ene · OA (docs/diseno/plan/hora-ciudad.md, tanda 4) · «Hoy» es el día del lugar en tres funciones que usaban el del Este o el de la base.
--   · link_confirmar_pasa (0297): el tope del día de «Confirmar» se cuenta en el día de la ciudad del ENVÍO (shipment_links.city_id: la copia shipment_links_antes de su envío
--     y no cambia). Lo demás, igual: una sola sentencia, solo un link vivo de la otra persona y sin la acción hecha, contra Configuración (link_confirmar_dia).
--   · plazos_alargar (0614): los horarios especiales que cuentan son los de ayer en adelante en la ciudad del negocio (zona_negocio).
--   · refrescar_filtros_hogar (0832): lo que venció en los últimos 3 días se mide en la ciudad de cada cosa: la licencia, la suya; lo declarado, la del negocio (como licencia_vale
--     y negocios_que_declaran). El margen de UTC solo acota para usar el índice (el día de un lugar es el de UTC, el anterior o el siguiente); decide la zona de la ciudad.
-- compatible: las mismas firmas; en las cinco ciudades de hoy (hora del Este) dan lo mismo. Repetible.
-- Vuelta atrás: link_confirmar_pasa de 0297, plazos_alargar de 0614 y refrescar_filtros_hogar de 0832.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function link_confirmar_pasa(p_hash text) returns boolean language plpgsql as $$
declare n integer;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  update shipment_links k set confirm_n = case when k.confirm_day = hoy_en_ciudad(k.city_id) then k.confirm_n + 1 else 1 end, confirm_day = hoy_en_ciudad(k.city_id)
   where k.token_hash = p_hash and k.role = 'counterpart' and k.revoked_at is null and k.expires_at > now() and k.acted_at is null
  returning k.confirm_n into n;
  -- null: el link no está vivo (o ya se confirmó): no cuenta; la web dice «ya no sirve», no «el tope de hoy» (revisión de 9w-12k1).
  if n is null then return null; end if;
  return n <= cfg_int('link_confirmar_dia');
end $$;

create or replace function plazos_alargar(p_biz text) returns int language plpgsql as $$
declare v_marca text; v_n int; v_hoy date;
begin
  if not exists (select 1 from operations o where o.business_id = p_biz and o.status = 'pending' and o.respond_by > clock_timestamp() and o.kind = 'appointment') then return 0; end if;
  v_hoy := (now() at time zone zona_negocio(p_biz))::date; -- el día del negocio
  select p_biz || ':' || md5(concat_ws('|', b.closed_on, b.temp_closed_until,
           (select string_agg(h::text, ',' order by h.weekday) from business_hours h where h.business_id = b.id and h.module = ''),
           (select string_agg(s::text, ',' order by s.id) from special_hours s where s.business_id = b.id and s.status = 'active' and s.date_to >= v_hoy - 1)))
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

create or replace function refrescar_filtros_hogar(p_tope int default 200) returns int language sql as $$
  with c as (select d.business_id as id from business_declarations d join businesses x on x.id = d.business_id join cities ci on ci.id = x.city_id
              where d.status = 'on' and d.expires_on between (now() at time zone 'UTC')::date - 4 and (now() at time zone 'UTC')::date + 1
                and d.expires_on between (now() at time zone ci.timezone)::date - 3 and (now() at time zone ci.timezone)::date
             union select l.business_id from licenses l join businesses x on x.id = l.business_id and x.category_id = 'NEG-HOGAR' join cities ci on ci.id = l.city_id
              where l.expires_on between (now() at time zone 'UTC')::date - 4 and (now() at time zone 'UTC')::date + 1
                and l.expires_on between (now() at time zone ci.timezone)::date - 3 and (now() at time zone ci.timezone)::date),
       v as (select b.id from businesses b join c on c.id = b.id where b.category_id = 'NEG-HOGAR' and b.filter_values is distinct from filtros_derivados(b) limit p_tope),
       u as (update businesses b set filter_values = b.filter_values from v where b.id = v.id returning 1)
  select count(*)::int from u
$$;

commit;
