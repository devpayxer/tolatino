-- 0770 · 24 dic · Urgencias (Hogar y Auto): el precio de salida que vio la persona es lo más que puede acabar pagando sin decir que sí otra vez (lib/urgencia-ronda.ts).
--   · request_targets.precio_visto_cents: el precio del servidor, en centavos, cuando la solicitud salió a ese negocio. La visita nace con el menor entre ese y el de hoy.
--   · Solo se escribe al crear el destino o cuando vuelve a salir (de «no contestó» o «la tomó otro» a «enviada»): cambiar el precio del servicio no lo mueve, y la base lo cuida.
--   Vacía (null) en lo que no es urgencia y en lo pedido antes: vale el precio del servicio, como hasta ahora. No es un dato personal.
-- compatible: una columna nueva sin valor de fábrica (no reescribe la tabla) que la app anterior no lee ni escribe. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table request_targets add column if not exists precio_visto_cents integer;
comment on column request_targets.precio_visto_cents is 'Urgencias: el precio de salida, en centavos, cuando la solicitud salió a ese negocio. La visita nace con el menor entre este y el de hoy. null = sin ese dato';
alter table request_targets drop constraint if exists request_targets_precio_visto_check;
alter table request_targets add constraint request_targets_precio_visto_check check (precio_visto_cents >= 0) not valid;
alter table request_targets validate constraint request_targets_precio_visto_check;

create or replace function request_targets_precio_visto() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.precio_visto_cents is distinct from old.precio_visto_cents and not (old.status in ('expired', 'lost') and new.status = 'sent') then
    raise exception 'request_targets: el precio que vio la persona solo cambia cuando la solicitud vuelve a salir' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists request_targets_precio_visto on request_targets;
create trigger request_targets_precio_visto before update of precio_visto_cents on request_targets for each row execute function request_targets_precio_visto();
select tolatino_privilegios();
commit;
