-- 0287 · Revisión de 9w-12e (regla 14: lo sensible lo revisa otro modelo). El Mandao de una cuenta que se está borrando no sale ni se cobra.
-- Quien pide «Borrar mi cuenta» queda con users.delete_at (30 días para arrepentirse; su status sigue 'active'). Hasta hoy su Mandao programado se
-- abría igual al llegar la ventana (despacho_programados → buscando → un repartidor va a su casa y al «Recogí» se cobra lo retenido), y, vencidos los 30
-- días, la purga esperaba a ese viaje (tramo_necesita_direccion, 0286) con la dirección guardada.
-- (1) despacho_programados (la de 0280, igual) se salta el tramo de un Mandao cuya cuenta tiene delete_at: no busca repartidor. El Envío de un negocio
--     no cambia (es del negocio, no de la cuenta de quien lo anotó). Lo que ya busca o va en camino sigue (se pidió «ahora», antes de borrar).
-- (2) Lo que queda programado lo cancela el barrido del Mandao, sin cargo y soltando lo retenido (lib/mandao-barrido.ts › cancelarDeCuentasEnBorrado →
--     mandao-cliente.ts › cancelarPorBorrado), cuando llega su ventana o cuando vencen los 30 días; así la purga no espera a un viaje que no saldrá.
--     El «cada semana» no pide (pedirCadaSemana) y lo de fuera de sesión no retiene (cobrarYAbrir). Guardián mandaoDeCuentaEnBorrado.
-- compatible: misma firma y misma forma de lo que devuelve; la app anterior la llama igual y solo recibe menos filas (las de cuentas en borrado, que
-- con la app anterior quedan programadas, sin salir ni cobrarse, hasta que la app nueva las cancela).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function despacho_programados() returns table (leg_id bigint, operation_id bigint) language plpgsql as $$
declare x record;
begin
  for x in select l.id, l.operation_id from delivery_legs l join shipments s on s.operation_id = l.operation_id
            where l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null and s.window_start is not null and s.when_mode in ('later', 'counterpart')
              and s.window_start <= now() + make_interval(mins => cfg_int('despacho_programado_min'))
              and not (s.service = 'mandao' and exists (select 1 from users u where u.id = s.requested_by and u.delete_at is not null))
            order by s.window_start, l.id limit 200 for update of l skip locked loop
    perform tramo_mover(x.id, 'searching', null, 'system', null, 'Programado: buscamos repartidor antes de la ventana', null, null, null);
    leg_id := x.id; operation_id := x.operation_id;
    return next;
  end loop;
end $$;

commit;
