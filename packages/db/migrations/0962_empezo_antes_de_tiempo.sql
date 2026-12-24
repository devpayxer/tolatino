-- 0962 · 23 dic · Inscripciones: «Empezó» o «Terminó» marcados a mano antes del día en que empieza vuelven a «confirmada».
--   Desde ahora se marcan desde ese día (lib/inscripciones.ts › marcarInsc). Vale para Cursos, Niños, Deporte e Iglesias. Solo toca lo que todavía no empieza; el día que toque, el barrido lo pasa a «en curso» como siempre. El dinero no se mueve.
-- compatible: solo datos, con estados que la app anterior ya conoce. Vuelta atrás: ninguna. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
with r as (
  update operations o set status = 'confirmed', status_detail = null, done_at = null, details = o.details - 'cert_given', updated_at = now()
    from cities c
   where c.id = o.city_id and o.kind = 'enrollment' and (o.details->>'starts_on')::date > (now() at time zone c.timezone)::date
     and ((o.status = 'confirmed' and o.status_detail = 'started') or o.status = 'done')
     and not exists (select 1 from reviews v where v.operation_id = o.id)
  returning o.id)
insert into operation_events (operation_id, kind, actor, note)
select id, 'insc_fix', 'system', '{"es":"Se había marcado antes de empezar: vuelve a confirmada","en":"It had been marked before it started: back to confirmed"}'::jsonb from r;
commit;
