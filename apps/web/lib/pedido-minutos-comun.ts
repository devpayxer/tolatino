/* C-4a (K1, regla 1) · Los toques de «Más minutos» (como DoorDash Merchant, de cinco en cinco). El tope en total lo pone Configuración (pedido_extra_max_min). */
export const TOQUES_MIN = [5, 10, 15, 30] as const;
/* Lo que el panel enseña de un pedido al que se le pueden pedir más minutos (null = no se puede: por aceptar, listo, en camino, un encargo). */
export type MasMin = { extra: number; tope: number; hora: string /* la que ve el cliente ahora */; entrega: boolean; drive: "pedido" | "pidiendo" | null /* el viaje de DoorDash: ya lo aceptó, o se está pidiendo todavía */ };
