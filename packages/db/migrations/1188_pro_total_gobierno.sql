-- 1188 · 24 dic · Profesionales · Al mandar el total por escrito, la oficina dice qué pasa con la tarifa del gobierno: va aparte, ya está incluida en su honorario o no lleva.
--   · gov_como: 'aparte' (con su cantidad en gov_cents, o sin ella), 'incluida' o 'no'. Nulo: un total de antes, o la oficina no lo dijo; se lee como hasta hoy.
--   · gov_in_cents: cuánto del honorario es la tarifa, solo si va incluida y la oficina lo puso. No se suma a nada: total_cents sigue siendo honorario − crédito + gov_cents.
-- Un total mandado tampoco cambia en esto (written_totals_inmutable).
--
-- compatible: dos columnas con valor de fábrica; la app de antes escribe y lee igual. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table written_totals add column if not exists gov_como text, add column if not exists gov_in_cents integer not null default 0;
alter table written_totals drop constraint if exists written_totals_gobierno;
alter table written_totals add constraint written_totals_gobierno check (
  (gov_como is null or gov_como in ('aparte', 'incluida', 'no'))
  and (gov_cents = 0 or coalesce(gov_como, 'aparte') = 'aparte')
  and gov_in_cents >= 0 and gov_in_cents <= fee_cents and (gov_in_cents = 0 or coalesce(gov_como, '') = 'incluida')) not valid;
alter table written_totals validate constraint written_totals_gobierno;
create or replace function written_totals_inmutable() returns trigger language plpgsql as $$
begin
  if old.status = 'accepted' then raise exception 'el total aceptado no se puede cambiar'; end if;
  if new.total_cents <> old.total_cents or new.fee_cents <> old.fee_cents or new.gov_cents <> old.gov_cents or new.credit_cents <> old.credit_cents or new.extras <> old.extras
     or new.gov_como is distinct from old.gov_como or new.gov_in_cents <> old.gov_in_cents
     or new.kept <> old.kept or new.change_reason is distinct from old.change_reason or new.operation_id <> old.operation_id or new.version <> old.version then
    raise exception 'un total mandado no se cambia: se manda una versión nueva';
  end if;
  return new;
end $$;
commit;
