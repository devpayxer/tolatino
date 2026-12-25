-- Doctores · DO-2 (S9, IF): las aseguradoras son de cada estado. Medicaid y CHIP cambian de planes y de reglas en cada uno, y las compañías privadas no son las mismas.
--   · insurers: la llave pasa de (key) a (state, key): «medicaid» de PA y «medicaid» de otro estado son dos filas, cada una con sus planes.
--   · user_insurances.state: de qué estado es el seguro que guardó la persona (nulo en «No tengo seguro»). Lo que hay hoy es de PA, el único estado con catálogo.
-- El equipo las lleva en Super Admin › Catálogo › Seguros, por estado. Un plan se oculta con "hidden": true dentro de plans (nada se borra).
-- compatible: la app anterior lee state = 'PA', que sigue igual, y al guardar un seguro deja state nulo (se lee con el nombre de su clave). Repetible.
-- Vuelta atrás: mientras solo haya filas de PA, la llave vuelve a (key).
begin;
set local lock_timeout = '5s';
alter table user_insurances add column if not exists state text check (state ~ '^[A-Z]{2}$');
-- Lo guardado hasta hoy es del estado de su aseguradora (hoy cada una está en uno solo).
update user_insurances u set state = i.state from insurers i where i.key = u.insurer and u.state is null;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'insurers'::regclass and contype = 'p' and cardinality(conkey) = 2) then
    alter table user_insurances drop constraint if exists user_insurances_insurer_fkey;
    alter table insurers drop constraint insurers_pkey;
    alter table insurers add constraint insurers_pkey primary key (state, key);
    alter table insurers add constraint insurers_state_check check (state ~ '^[A-Z]{2}$');
    alter table user_insurances add constraint user_insurances_insurer_fkey foreign key (state, insurer) references insurers (state, key);
  end if;
end $$;
commit;
