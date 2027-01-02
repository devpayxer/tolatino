/* 1 ene · De quién es una venta: de quien tenía el negocio cuando se vendió, la misma regla de Cobros, del cierre y de «Vendido hoy» (operacion_de_dueno_anterior, 1475; dos
   cuentas juntadas son la misma persona). Solo texto SQL fijo: lo usan las reglas de lo que ve un negocio, sin más que importar. Guardián ayudaDeSuDueno.
   · VENTA_DE_HOY: de una fila con business_id y operation_id. Lo que el negocio decide a mano sobre el dinero de algo ya hecho.
   · AYUDA_DE_HOY: de una help_requests. Todo lo que el negocio lee o toca de una ayuda: la lista, el detalle, responder, reponer, los avisos, las fotos, el teléfono, la dirección y la nota.
     Es de quien hizo el trabajo y recibió el dinero (operacion_ayuda_de_hoy, 1518): una cita reservada antes y hecha y cobrada por quien está hoy es suya; con un cobro de cada quien, o si no consta, del equipo.
     «No me atendieron» y «Sí fui» preguntan por la visita, no por la venta: las contesta quien tenía el negocio a esa hora, porque es quien sabe si alguien la atendió. */
export const VENTA_DE_HOY = (p: string) => `(not negocio_tuvo_otro_dueno(${p}.business_id) or not coalesce(operacion_de_dueno_anterior(${p}.business_id, ${p}.operation_id), true))`;
const VISITA_DE_HOY = (h: string) => `(${h}.reason in ('noatendio', 'sifui') and exists (select 1 from operations ov join businesses bv on bv.id = ov.business_id where ov.id = ${h}.operation_id and negocio_dueno_al(ov.business_id, coalesce(ov.done_at, ov.scheduled_at)) = cuenta_que_queda(bv.owner_user_id)))`;
export const AYUDA_DE_HOY = (h = "h") => `(operacion_ayuda_de_hoy(${h}.business_id, ${h}.operation_id) is true or ${VISITA_DE_HOY(h)})`;
/* Una disputa es de quien recibió ese cobro; si no se sabe cuál fue, de quien es la ayuda de esa operación. d: disputes; o: operations. */
export const DISPUTA_DE_HOY = (d: string, o: string) => `(case when ${d}.payment_id is null then operacion_ayuda_de_hoy(${o}.business_id, ${o}.id) is true else cobro_de_otro_dueno(${d}.payment_id) is false end)`;
