/* 24 dic (Belleza, regla 6) · Mientras al negocio le quede algo vivo, Hoy, Clientes, el detalle y la campana siguen a mano, aunque haya apagado el módulo o le hayan cambiado la categoría. Una sola
   condición para la barra, el aterrizaje y El Compa del panel. `b` es el negocio en la consulta de quien la usa. Índice operations_vivas_idx (0620). */
const TIPOS = `'order', 'market_order', 'hold', 'appointment', 'party', 'private_event', 'table', 'night', 'trip', 'enrollment', 'visit', 'rental', 'plan'`;
export const LE_QUEDA_VIVO = (b: string) => `exists (select 1 from operations lv where lv.business_id = ${b}.id and lv.kind in (${TIPOS}) and lv.status in ('pending', 'change_proposed', 'confirmed'))`;
/* De qué clase es lo que le queda (operations.kind). */
export const TIPOS_VIVOS = (b: string) => `array(select distinct lv.kind from operations lv where lv.business_id = ${b}.id and lv.kind in (${TIPOS}) and lv.status in ('pending', 'change_proposed', 'confirmed'))`;
/* La cita que a una persona todavía le queda por delante (`o`): la que frena su baja del equipo (lib/equipo-salida.ts) y la que el panel cuenta en «Saliendo». */
export const CITA_POR_DELANTE = `o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') in ('', 'seg') and o.scheduled_at > now()`;
