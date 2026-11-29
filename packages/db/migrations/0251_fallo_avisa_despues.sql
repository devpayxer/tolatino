-- 0251 · Lo que dejó la revisión de Fable de la 0249 (29 nov, LAUNCH 9q «0249: lo que queda»): el aviso de un «no» (y el de la espera por la cuenta de
-- cobro del negocio) salía ANTES de la transacción que decide si se aplica, con lo leído sin candado: si entre el aviso y la transacción el cliente cambiaba
-- la tarjeta, pausaba o cancelaba, la transacción no contaba nada y el aviso ya había prometido un reintento, una pausa o una espera. Ahora se decide DENTRO
-- de la transacción, con el plan tomado, y el aviso sale DESPUÉS, con lo que de verdad se aplicó; lo que se debe avisar queda anotado en la MISMA
-- transacción, para que el barrido lo mande si el proceso se corta entre confirmar y avisar.
--   (1) offsession_charges.fail_step suma 'applied' (lo del flujo ya está aplicado y faltan sus avisos) y fail_notice (los avisos que faltan, tal cual se
--       mandan: a quién, la plantilla, sus valores y su llave unaVez). Transiciones: owed → applied | done | skipped; applied → done. fail_notice solo entra
--       con owed → applied y ya no cambia. fail_step_at lo pone la base en cada cambio (el barrido mide su espera desde ahí). El índice del barrido pasa a
--       mirar también 'applied'.
--   (2) plan_subscriptions.notice_owed: los avisos que debe el plan por su espera de la cuenta de cobro del negocio (al empezar a esperar: el cliente, el
--       negocio y la alerta del equipo; al seguir: «tu plan sigue»), anotados en la MISMA transacción que la espera o que el seguir y vaciados cuando
--       quedaron. Nula = nada que avisar. Índice parcial para el barrido.
-- Lo que esperan las lecturas y las escrituras: las columnas son nuevas y nulas (no reescriben las tablas) y sus índices parciales nacen casi vacíos. Con el
-- tope de migracionConTope.
-- compatible: las columnas son nuevas y nulas y la app anterior no las lee ni las escribe; el disparador nuevo sigue dejando todo lo que la app de la 0249 hace (owed → done | skipped con fail_step_at de la base) y solo suma 'applied' con sus avisos, que la app anterior nunca escribe (si encuentra una 'applied' no la toma: busca 'owed'); el check de fail_step solo suma un valor.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- (1) 'applied' y sus avisos.
alter table offsession_charges add column if not exists fail_notice jsonb;
alter table offsession_charges drop constraint if exists offsession_charges_fail_step_check;
alter table offsession_charges add constraint offsession_charges_fail_step_check check (fail_step in ('owed', 'applied', 'done', 'skipped')) not valid;
alter table offsession_charges validate constraint offsession_charges_fail_step_check;
create or replace function offsession_charges_fallo() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.fail_step := null; new.fail_step_at := null; new.fail_notice := null; return new; end if;
  if new.fail_step is distinct from old.fail_step
     and not ((old.fail_step is null and new.fail_step = 'owed' and old.status = 'pending' and new.status = 'failed'
               and (new.kind = 'plan' or (new.kind = 'renta' and new.detail->>'que' in ('tarde', 'dia'))))
           or (old.fail_step = 'owed' and new.fail_step in ('applied', 'done', 'skipped'))
           or (old.fail_step = 'applied' and new.fail_step = 'done')) then
    raise exception 'cobro_fuera_fallo: % no pasa a %', coalesce(old.fail_step, 'nada'), coalesce(new.fail_step, 'nada');
  end if;
  if new.fail_notice is distinct from old.fail_notice and not (old.fail_step = 'owed' and new.fail_step = 'applied' and old.fail_notice is null and new.fail_notice is not null) then
    raise exception 'cobro_fuera_fallo: fail_notice entra con lo aplicado y no cambia';
  end if;
  if new.fail_step is distinct from old.fail_step then new.fail_step_at := now();
  elsif new.fail_step_at is distinct from old.fail_step_at then raise exception 'cobro_fuera_fallo: fail_step_at lo pone la base';
  end if;
  return new;
end $$;
drop trigger if exists offsession_charges_fallo on offsession_charges;
create trigger offsession_charges_fallo before insert or update on offsession_charges for each row execute function offsession_charges_fallo();
drop index if exists offsession_charges_fallo_idx;
create index if not exists offsession_charges_fallo2_idx on offsession_charges (closed_at) where fail_step in ('owed', 'applied');

-- (2) Los avisos que debe el plan por la espera de la cuenta de cobro del negocio.
alter table plan_subscriptions add column if not exists notice_owed jsonb;
create index if not exists plan_subs_aviso_debido_idx on plan_subscriptions (updated_at) where notice_owed is not null;

commit;
