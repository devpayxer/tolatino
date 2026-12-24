-- 0823 · Puerta · El conteo y los RSVP que se marcaron sin señal, al subir (24 dic).
-- Suben con las mismas reglas que un boleto escaneado sin señal (0113): la sesión de la cola (puerta_sesion_cola, sin tocarla: la que cerró el panel o el barrido
-- todavía sube; la revocada o quitada, no) y la hora a la que pasó, corregida con el reloj del teléfono, no la hora de subir.
--   · con la puerta permitida a esa hora, cuenta; después de la hora de cerrar la puerta, no, y queda dicho por qué;
--   · quien entró sin señal se queda adentro aunque pase el aforo (decidido): el freno es solo de lo que se marca en línea.
-- compatible: agrega una función; puerta_contar y puerta_rsvp quedan como estaban (la app anterior las sigue usando).
-- vuelta atrás: la app anterior no llama a puerta_conteo_cola; drop function puerta_conteo_cola(uuid, bigint, uuid, text, bigint, int, text, timestamptz, int, boolean, bigint).
begin;
set local lock_timeout = '5s';
create or replace function puerta_conteo_cola(p_scan uuid, p_session bigint, p_user uuid, p_tipo text, p_rsvp bigint, p_n int, p_dir text, p_at_device timestamptz, p_offset_ms int,
                                              p_local_in boolean, p_sync bigint) returns ticket_scans language plpgsql as $$
declare sc ticket_scans; s door_sessions; d event_dates; e events; v rsvps; r text; k int := 0; asked int := least(greatest(coalesce(p_n, 1), 1), 20); dentro int; eff timestamptz; sk boolean; tarde boolean;
begin
  sc := puerta_repetido(p_scan);
  if sc.id is not null then
    if sc.session_id <> p_session then raise exception 'puerta_id_ajeno: ese escaneo es de otra puerta'; end if;
    return sc;
  end if;
  s := puerta_sesion_cola(p_session, p_user);
  if p_dir not in ('in', 'out') then raise exception 'puerta_direccion'; end if;
  if p_tipo = 'rsvp' then select * into v from rsvps where id = p_rsvp for update; end if;
  select * into d from event_dates where id = s.event_date_id for no key update;
  select * into e from events where id = d.event_id;
  eff := p_at_device + make_interval(secs => coalesce(p_offset_ms, 0) / 1000.0);
  sk := p_at_device is null or abs(coalesce(p_offset_ms, 0)) > cfg_int('puerta_reloj_desvio_seg') * 1000
        or eff < s.started_at - interval '1 minute' or eff > coalesce(s.ended_at, now()) + interval '1 minute';
  eff := least(greatest(coalesce(eff, now()), s.started_at), coalesce(s.ended_at, now()), now());
  tarde := eff > coalesce(puerta_cierre_at(d.id), 'infinity'::timestamptz);
  if p_tipo = 'rsvp' then
    if v.id is null then return puerta_registrar_offline(p_scan, s, 'unknown', null, null, null, 'in', 0, 0, 'not_found', 'rejected', null, p_at_device, eff, p_offset_ms, sk, asked, coalesce(p_local_in, false), 'valid', p_sync); end if;
    if v.event_id <> d.event_id then return puerta_registrar_offline(p_scan, s, 'unknown', null, null, null, 'in', 0, 0, 'wrong_event', 'rejected', null, p_at_device, eff, p_offset_ms, sk, asked, coalesce(p_local_in, false), 'valid', p_sync); end if;
    if v.event_date_id <> d.id then r := 'wrong_day';
    elsif v.status = 'cancelled' then r := 'void';
    elsif v.arrived_n >= v.party then r := 'already_used';
    elsif tarde then r := 'door_closed';
    else k := least(asked, v.party - v.arrived_n); r := 'valid';
    end if;
    sc := puerta_registrar_offline(p_scan, s, 'rsvp', null, v.id, null, 'in', k, k, r, case when r = 'valid' then 'accepted' else 'rejected' end, null, p_at_device, eff, p_offset_ms, sk, asked, coalesce(p_local_in, false), 'valid', p_sync);
    if sc.resolution = 'accepted' then
      perform set_config('tl.puerta', 'si', true);
      update rsvps set arrived_n = arrived_n + sc.admits_n, status = 'attended' where id = v.id;
      perform set_config('tl.puerta', '', true);
    end if;
    return sc;
  end if;
  if p_tipo <> 'contar' then raise exception 'puerta_direccion'; end if;
  if e.entry <> 'free' then raise exception 'puerta_no_cuenta: este evento entra con boleto o RSVP'; end if;
  if p_dir = 'out' then
    select inside_n into dentro from door_counts where event_date_id = d.id and door_name = s.door_name for no key update;
    k := least(asked, coalesce(dentro, 0)); r := case when k = 0 then 'not_inside' else 'count' end;
  elsif tarde then r := 'door_closed';
  else k := asked; r := 'count';
  end if;
  return puerta_registrar_offline(p_scan, s, 'count', null, null, null, p_dir, k, case when p_dir = 'in' then k else 0 end, r, case when r = 'count' then 'accepted' else 'rejected' end, null,
                                  p_at_device, eff, p_offset_ms, sk, asked, coalesce(p_local_in, false), 'count', p_sync);
end $$;
select tolatino_privilegios();
commit;
