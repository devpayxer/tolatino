-- 0598 · 23 dic · Hogar H-1b (docs/diseno/plan/plazo-del-negocio.md, regla 10) · El plazo del negocio en la Ayuda y en «No me atendieron» se guarda al pedirla y cuenta su horario.
--   · plazo_ayuda: lo que llegue más tarde entre las horas de reloj de Configuración (ayuda_negocio_h, 24 de fábrica) y plazo_min_abierto_h con el local abierto. Nunca más de 7 días:
--     siempre se resuelve. Sin horario puesto, por reloj, como antes. Las horas de la noche cuentan: el piso de reloj ya cubre el día.
--   · help_requests.respond_by: lo pone la base, al crear la solicitud y al ampliarla (dos disparadores: cubre a todos los que la escriben, también a la app anterior). Un cambio de
--     horario posterior no lo alarga: nadie aplaza su propia devolución. Vacía = las horas de reloj de antes (así la leen todos).
--   · Las abiertas que todavía no vencían se rellenan; la que ya venció se queda como estaba: el plazo no vuelve atrás.
--
-- compatible: una columna que admite nulo, dos funciones, dos disparadores y un índice parcial; la app anterior no la lee. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function plazo_ayuda(p_biz text, p_desde timestamptz default now()) returns timestamptz language sql stable set search_path = public, pg_temp as $$
  select z.vence from plazo_negocio(p_biz, p_desde, cfg_int('plazo_min_abierto_h') * 60, p_desde + interval '7 days', p_desde + make_interval(hours => cfg_int('ayuda_negocio_h'))) z
$$;

alter table help_requests add column if not exists respond_by timestamptz;
comment on column help_requests.respond_by is 'Hasta cuándo contesta el negocio (plazo_ayuda). Se fija al pedir y al ampliar. Nula: widened_at o created_at más ayuda_negocio_h de reloj.';

create or replace function help_requests_plazo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.respond_by := plazo_ayuda(new.business_id, coalesce(new.widened_at, new.created_at, now()));
  return new;
end $$;
drop trigger if exists help_requests_plazo_nace on help_requests;
create trigger help_requests_plazo_nace before insert on help_requests for each row when (new.respond_by is null) execute function help_requests_plazo();
drop trigger if exists help_requests_plazo_amplia on help_requests;
create trigger help_requests_plazo_amplia before update of widened_at on help_requests for each row when (new.widened_at is distinct from old.widened_at) execute function help_requests_plazo();

update help_requests h set respond_by = plazo_ayuda(h.business_id, coalesce(h.widened_at, h.created_at))
 where h.status = 'open' and h.respond_by is null and coalesce(h.widened_at, h.created_at) + make_interval(hours => cfg_int('ayuda_negocio_h')) > now();

-- Lo que miran cada minuto los barridos: las abiertas, por su plazo.
create index if not exists help_requests_vence_idx on help_requests ((coalesce(respond_by, widened_at, created_at))) where status = 'open';

update config_keys set help = '{"es":"De reloj. Si en ese tiempo el negocio no tuvo abiertas las horas mínimas, el plazo sigue hasta que las tenga, con un tope de 7 días. Lo ya pedido conserva su plazo.","en":"Clock hours. If the business was not open for the minimum hours in that time, the deadline runs until it is, up to 7 days. Requests already sent keep their deadline."}'
 where key = 'ayuda_negocio_h' and help is null;

select tolatino_privilegios();
commit;
