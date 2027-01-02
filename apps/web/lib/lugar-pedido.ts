/* 22 dic · Dónde vive cada quien, en un pedido (Comida, Mercados, Tiendas). ÚNICO lugar de la regla; la condición vive en la consulta: lo exacto no sale de
   la base si no toca (la pantalla no lo recibe para esconderlo). Guardián direccionDelPedido; la hermana de las citas es lib/lugar-auto.ts.
   · La dirección y el teléfono del cliente, para el negocio: con el pedido aceptado; entregado, un día más, o mientras una ayuda espera al negocio o al equipo, y un día más
     tras contestarla (se pudo dejar en otra puerta). Sin aceptar, rechazado, vencido o cancelado: solo el código postal y las millas. En la vista de solo lectura del equipo, nunca.
   · La casa de quien trabaja desde casa, para el cliente: con el pedido aceptado y hasta un día después de recogerlo.
   Sin fecha de cierre (done_at vacío), cerrado: nunca un nulo que caiga del lado de enseñar.
   `o` es el alias de operations; sale en texto SQL fijo, sin nada que escriba una persona. */
import { AYUDA_DE_HOY, DISPUTA_DE_HOY } from "./de-quien-sql";

const UN_DIA_MAS = (o: string) => `${o}.status = 'done' and ${o}.done_at > now() - interval '24 hours'`;
export const VE_AL_CLIENTE = (o: string) =>
  `coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}) or (${o}.status = 'done' and exists (select 1 from help_requests hr where hr.operation_id = ${o}.id and ${AYUDA_DE_HOY("hr")} and (hr.status in ('open', 'escalated') or (hr.status = 'answered' and hr.reply_at > now() - interval '24 hours')))), false)`;
export const VE_LA_CASA = (o: string) => `coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}), false)`;
/* Una mesa que nadie cierra sigue «confirmada»: la casa deja de verse dos días después de su hora. */
export const VE_LA_CASA_MESA = (o: string) => `(${VE_LA_CASA(o)} and ${o}.scheduled_at > now() - interval '48 hours')`;
/* 23 dic · La nota de la persona y lo que contestó, para el negocio y en cualquier motor: mientras decide (sin contestar o con otra hora propuesta), con lo pedido en marcha, un día más tras
   terminar, con una ayuda o una disputa del banco abierta (y un día tras contestar la ayuda), y hasta 30 días si el negocio anotó que todavía no le pagan. Después, no: quien la escribió la sigue
   viendo siempre. En la vista del equipo, nunca:  const NOTA = soloLectura() ? "false" : VE_LA_NOTA("o");  … case when ${NOTA} then o.customer_note end as nota
   Lo que nadie cierra (mesa, evento privado, fiesta) usa VE_LA_NOTA_FECHA: confirmado, hasta dos días después de su hora. */
const CASO_ABIERTO = (o: string) =>
  `exists (select 1 from help_requests hr where hr.operation_id = ${o}.id and ${AYUDA_DE_HOY("hr")} and (hr.status in ('open', 'escalated') or (hr.status = 'answered' and hr.reply_at > now() - interval '24 hours'))) or exists (select 1 from disputes dp where dp.operation_id = ${o}.id and ${DISPUTA_DE_HOY("dp", o)} and dp.status in ('needs_response', 'under_review'))`;
const SIN_PAGAR = (o: string) => `${o}.status = 'done' and ${o}.local_paid = 'unpaid' and ${o}.done_at > now() - interval '30 days'`;
const NOTA = (o: string, enMarcha: string) => `coalesce(${o}.status in ('pending', 'change_proposed') or (${enMarcha}) or (${UN_DIA_MAS(o)}) or (${SIN_PAGAR(o)}), false) or ${CASO_ABIERTO(o)}`;
export const VE_LA_NOTA = (o: string) => `(${NOTA(o, `${o}.status = 'confirmed'`)})`;
export const VE_LA_NOTA_FECHA = (o: string) => `(${NOTA(o, `${o}.status = 'confirmed' and ${o}.scheduled_at > now() - interval '48 hours'`)})`;
/* Los datos del pedido como los puede ver el negocio: sin calle, apartamento ni cómo entregar cuando no toca. */
export const DETALLES_PARA_NEGOCIO = (o: string, ve: string) =>
  `case when ${ve} then ${o}.details else (${o}.details - 'to' - 'drop') || case when ${o}.details ? 'to' then jsonb_build_object('to', jsonb_build_object('zip', ${o}.details->'to'->'zip', 'mi', ${o}.details->'to'->'mi')) else '{}'::jsonb end end`;

/* MER-0b (D5) · Una sola regla para el envío de un mercado, para la página, /mercado, el panel y el servidor: se paga con tarjeta, y sin el punto del mercado en el mapa no se mide la distancia.
   Nulo: se ofrece (o está apagado). */
export const sinEnvioMerc = (x: { delivery: boolean; tarjeta: boolean; punto: boolean }): "tarjeta" | "punto" | null => (!x.delivery ? null : !x.tarjeta ? "tarjeta" : !x.punto ? "punto" : null);
