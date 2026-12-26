-- 1272 · 24 dic · Dinero (KG + JP, pieza 3 de 6). El caso del equipo cuando el mes de un plan queda en revisión (plan_months.state = 'review'): su pago tiene una
-- devolución en camino o fallida, o una disputa. Lo abre y lo cierra lib/plan-meses.ts › mesSegunPago, en la transacción de quien anota o confirma.
-- (1) queue_items acepta la cola «plan» y el sujeto «plan_month» (subject_id = plan_months.id). La pantalla de Colas y sus roles llegan con la pieza 6.
-- (2) caso_partes, con su rama (la persona del plan y su negocio: nadie del equipo decide lo suyo), va en la 1342, después de la 1339 y la 1340, que también la escriben.
-- Prueba: pruebas/e2e/plan-meses-dinero.cjs. Guardián planUnMesUnPago.
-- compatible: los dos checks solo SUMAN un valor; la app anterior no abre casos de esta cola.
-- Vuelta atrás: puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'ampliar_check: no existe el check % de %', nombre, t; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;
do $$ begin
  perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['plan']);
  perform pg_temp.ampliar_check('queue_items', 'queue_items_subject_kind_check', array['plan_month']);
end $$;

-- caso_partes (de quién es el caso de un mes de un plan) va en la 1342, con las demás partes de la 1340.
select tolatino_privilegios();
commit;
