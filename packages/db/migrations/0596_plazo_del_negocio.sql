-- 0596 · 23 dic · Hogar H-1b (docs/diseno/plan/plazo-del-negocio.md) · El plazo que tiene un negocio para contestar cuenta solo con el local abierto.
--   · plazo_negocio: la ÚNICA cuenta. Suma minutos abiertos desde un instante, con los tramos de negocio_rangos_dia (especiales, feriados que marcó, temporada y cierre
--     temporal), «Cerrar por hoy» y la zona de su ciudad. Un tramo que termina antes de empezar sigue al otro día; 23:59 y 24:00 son medianoche. Se suma en segundos: el
--     cambio de hora sale bien.
--       vence: p_min minutos abiertos después de p_desde; nunca antes de p_piso ni después de p_tope (el tope manda).
--       abre: p_desde si está abierto; si no, cuándo abre. Nulo si no abre en 14 días.
--       abiertos_min: minutos abiertos entre p_desde y p_tope: lo que de verdad tiene para contestar. Nulo sin tope.
--       con_horario: falso si nunca puso horario; ahí cuenta por reloj.
--       p_despierto: además no cuenta de 22:00 a 7:00, las horas en que los avisos al negocio callan (lib/avisos.ts y lib/push/cola.ts): un local de 24 horas no se entera a
--       las 3 AM de una cita. Es para las citas; lo que se pide y se sirve de noche (comida, mesas, noche) no lo usa.
--   · plazo_cita: lo mismo para una cita (reglas 3b y 4). p_hora: la de la cita; en un cambio de hora, la primera de las dos; nula si todavía no la eligió. p_envio: cuándo se envió la
--     solicitud (mover la hora no lo cambia). p_desde: desde cuándo corre. p_pide: cuándo eligió esa hora. Las horas salen de p_h (las de una solicitud
--     ya enviada) o, sin él, de booking_policies.expires_h (2 de fábrica); las devuelve en `horas`, para guardarlas.
--       Menos de 24: esas horas con el local abierto. 24 o más: lo que llegue más tarde entre esas horas de reloj desde p_pide y plazo_min_abierto_h con el local abierto (regla 5).
--       tope: 60 minutos antes de la cita (si la piden con menos de 90 minutos, media hora, sin pasar de su hora) y nunca después de cita_tope_envio.
--   · cita_tope_envio: 144 horas desde que se envió. El banco guarda lo retenido 7 días: queda uno para cobrar. Lo usan también mover la solicitud y la otra hora del negocio.
--   · operations.answer_from: desde cuándo corre el tiempo de respuesta (la apertura, si pidieron con el local cerrado).
--   · operations.answer_h: con cuántas horas se envió. Si el negocio cambia su plazo después, lo ya enviado sigue con las suyas (0597).
--   · plazo_min_abierto_h: en los plazos de 24 y 48 horas, las horas abiertas que el negocio tiene como mínimo.
--
-- compatible: tres funciones, dos columnas que admiten nulo y una clave; la app anterior no las lee. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function plazo_negocio(p_biz text, p_desde timestamptz, p_min int, p_tope timestamptz default null, p_piso timestamptz default null, p_despierto boolean default false)
returns table (vence timestamptz, abre timestamptz, abiertos_min int, con_horario boolean) language sql stable as $$
  with b as (
    select coalesce(c.timezone, 'America/New_York') as tz, x.closed_on,
           exists (select 1 from business_hours h where h.business_id = x.id and h.module = '' and h.open and jsonb_array_length(h.ranges) > 0) as hor
      from businesses x left join cities c on c.id = x.city_id where x.id = p_biz
  ), dias as (
    select b.tz, b.hor, (p_desde at time zone b.tz)::date + n as d, b.closed_on from b, generate_series(-1, 14) n where b.hor or p_despierto
  ), tramos as (
    select (x.d + x.a) at time zone x.tz as ini, (x.d + x.z + case when x.z <= x.a then interval '1 day' else interval '0' end) at time zone x.tz as fin
      from (select dias.tz, dias.d, (g->>0)::time as a, case when g->>1 in ('23:59', '24:00') then time '00:00' else (g->>1)::time end as z
              from dias, jsonb_array_elements(case when dias.hor then negocio_rangos_dia(p_biz, dias.d) else '[["00:00","00:00"]]'::jsonb end) g
             where dias.d is distinct from dias.closed_on) x
  ), noche as (
    select coalesce(range_agg(tstzrange((d + time '22:00') at time zone tz, (d + 1 + time '07:00') at time zone tz)), '{}'::tstzmultirange) as v from dias where p_despierto
  ), abiertos as ( -- juntos (dos tramos que se pisan no suman doble) y solo lo que queda desde p_desde
    select range_agg(tstzrange(ini, fin)) * tstzmultirange(tstzrange(p_desde, null)) - (select v from noche) as v from tramos where fin > ini
  ), s as (
    select lower(t) as a, upper(t) as z, sum(extract(epoch from upper(t) - lower(t))) over (order by lower(t)) as cum from abiertos, unnest(abiertos.v) t
  ), r as (
    select coalesce((select hor from b), false) as hor, exists (select 1 from b where b.hor or p_despierto) as cuenta,
           (select min(s.a) from s) as abre,
           (select min(s.z - make_interval(secs => (s.cum - p_min * 60)::float8)) from s where s.cum >= p_min * 60) as t,
           (select coalesce(sum(extract(epoch from least(s.z, p_tope) - s.a)), 0) from s where s.a < p_tope) as seg
  )
  select least(greatest(case when r.cuenta then coalesce(r.t, p_tope, p_desde + interval '14 days') else p_desde + make_interval(mins => p_min) end, p_piso), p_tope),
         case when r.cuenta then r.abre else p_desde end,
         case when p_tope is null then null when r.cuenta then floor(r.seg / 60)::int else greatest(0, floor(extract(epoch from p_tope - p_desde) / 60))::int end,
         r.hor
    from r
$$;

create or replace function cita_tope_envio(p_envio timestamptz) returns timestamptz language sql stable as $$ select p_envio + interval '144 hours' $$;

drop function if exists plazo_cita(text, timestamptz, timestamptz, timestamptz, timestamptz); -- contraer: la primera forma, sin p_h, nunca se sirvió (solo está en bases de trabajo); con las dos, la llamada sería ambigua
create or replace function plazo_cita(p_biz text, p_hora timestamptz, p_envio timestamptz default now(), p_desde timestamptz default now(), p_pide timestamptz default now(), p_h int default null)
returns table (vence timestamptz, abre timestamptz, abiertos_min int, con_horario boolean, tope timestamptz, horas int) language sql stable as $$
  select z.vence, z.abre, z.abiertos_min, z.con_horario, t.tope, h.h
    from (select least(case when p_hora is not null then greatest(p_hora - interval '60 minutes', least(p_pide + interval '30 minutes', p_hora)) end, cita_tope_envio(p_envio)) as tope) t
   cross join (select coalesce(p_h, (select bp.expires_h from booking_policies bp where bp.business_id = p_biz), 2)::int as h) h
   cross join lateral plazo_negocio(p_biz, p_desde, (case when h.h >= 24 then cfg_int('plazo_min_abierto_h') else h.h end) * 60, t.tope, case when h.h >= 24 then p_pide + make_interval(hours => h.h) end, true) z
$$;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('plazo_min_abierto_h', 1, 12, 4, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Plazos del negocio · horas abierto como mínimo","en":"Business deadlines · minimum open hours"}',
    '{"es":"En los plazos de 24 y 48 horas, el negocio tiene siempre al menos estas horas con el local abierto para contestar. Lo ya enviado conserva su plazo.","en":"In 24 and 48 hour deadlines, the business always has at least these many open hours to reply. Requests already sent keep their deadline."}', 72)
on conflict (key) do nothing;

alter table operations add column if not exists answer_from timestamptz, add column if not exists answer_h smallint;
comment on column operations.answer_h is 'Con cuántas horas para contestar se envió la solicitud de cita (plazo_cita.horas). Nulo: las de la política del negocio.';

select tolatino_privilegios();
commit;
