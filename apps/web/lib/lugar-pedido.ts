/* 22 dic · Dónde vive cada quien, en un pedido (Comida, Mercados, Tiendas). ÚNICO lugar de la regla; la condición vive en la consulta: lo exacto no sale de
   la base si no toca (la pantalla no lo recibe para esconderlo). Guardián direccionDelPedido; la hermana de las citas es lib/lugar-auto.ts.
   · La dirección y el teléfono del cliente, para el negocio: con el pedido aceptado; entregado, un día más, o mientras una ayuda espera al negocio o al equipo, y un día más
     tras contestarla (se pudo dejar en otra puerta). Sin aceptar, rechazado, vencido o cancelado: solo el código postal y las millas. En la vista de solo lectura del equipo, nunca.
   · La casa de quien trabaja desde casa, para el cliente: con el pedido aceptado y hasta un día después de recogerlo.
   Sin fecha de cierre (done_at vacío), cerrado: nunca un nulo que caiga del lado de enseñar.
   `o` es el alias de operations; sale en texto SQL fijo, sin nada que escriba una persona. */
const UN_DIA_MAS = (o: string) => `${o}.status = 'done' and ${o}.done_at > now() - interval '24 hours'`;
export const VE_AL_CLIENTE = (o: string) =>
  `coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}) or (${o}.status = 'done' and exists (select 1 from help_requests hr where hr.operation_id = ${o}.id and (hr.status in ('open', 'escalated') or (hr.status = 'answered' and hr.reply_at > now() - interval '24 hours')))), false)`;
export const VE_LA_CASA = (o: string) => `coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}), false)`;
/* Una mesa que nadie cierra sigue «confirmada»: la casa deja de verse dos días después de su hora. */
export const VE_LA_CASA_MESA = (o: string) => `(${VE_LA_CASA(o)} and ${o}.scheduled_at > now() - interval '48 hours')`;
/* Los datos del pedido como los puede ver el negocio: sin calle, apartamento ni cómo entregar cuando no toca. */
export const DETALLES_PARA_NEGOCIO = (o: string, ve: string) =>
  `case when ${ve} then ${o}.details else (${o}.details - 'to' - 'drop') || case when ${o}.details ? 'to' then jsonb_build_object('to', jsonb_build_object('zip', ${o}.details->'to'->'zip', 'mi', ${o}.details->'to'->'mi')) else '{}'::jsonb end end`;
