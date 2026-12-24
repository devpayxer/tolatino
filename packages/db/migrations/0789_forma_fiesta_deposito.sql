-- 0789 · 23 dic · Carril PAÍS (DI; docs/diseno/plan/interruptores-por-estado.md; dinero). La sexta forma por estado y ciudad: el depósito para apartar la fecha de una fiesta.
--   · Donde está cerrada, la fecha se pide igual y sin depósito (como un negocio sin cuenta de cobro). Lo ya pedido con su depósito termina.
--   · Nace abierta donde hoy funciona (Pensilvania). La puerta está en lib/fiestas-reservas.ts, antes de retener.
--   · filtros_a_la_vista: la de 0787 y, en Fiestas, «Aparta con depósito» (deposit) solo donde está abierta.
--
-- compatible: un valor más en la lista y una fila. Vuelta atrás: filtros_a_la_vista a la 0787; la fila puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table formas_por_lugar drop constraint if exists formas_por_lugar_forma_check;
alter table formas_por_lugar add constraint formas_por_lugar_forma_check check (forma in ('renta_deposito', 'auto_financiamiento', 'mesa_deposito', 'cita_video', 'apartado_abonos', 'fiesta_deposito'));

insert into formas_por_lugar (forma, state, abierta, reason) values ('fiesta_deposito', 'PA', true, 'Como estaba antes de los interruptores por estado (DI)') on conflict do nothing;

create or replace function filtros_a_la_vista(p_business text, p_cat text, p_fv text[]) returns text[] language sql stable as $$
  select case
    when p_cat = 'NEG-TIENDA' and p_fv && array['layaway'] and not forma_abierta('apartado_abonos', p_business) then array_remove(p_fv, 'layaway')
    when p_cat = 'NEG-SALUD' and p_fv && array['tele'] and not forma_abierta('cita_video', p_business) then array_remove(p_fv, 'tele')
    when p_cat = 'NEG-FIESTA' and p_fv && array['deposit'] and not forma_abierta('fiesta_deposito', p_business) then array_remove(p_fv, 'deposit')
    when p_cat = 'NEG-DEALER' and p_fv && array['itin', 'sincredito', 'enganche', 'reporta'] and not forma_abierta('auto_financiamiento', p_business)
      then array(select x from unnest(p_fv) with ordinality u(x, i) where x <> all (array['itin', 'sincredito', 'enganche', 'reporta']) order by i)
    else p_fv end
$$;

select tolatino_privilegios();
revoke delete, truncate on formas_por_lugar from tolatino_app;

commit;
