/* C-4a (K1, regla 1) · Los toques de «Más minutos» (como DoorDash Merchant, de cinco en cinco). El tope en total lo pone Configuración (pedido_extra_max_min). */
export const TOQUES_MIN = [5, 10, 15, 30] as const;
/* 31 dic (Panel nuevo) · «¿En cuánto está listo?» al aceptar, como en el modelo (y como DoorDash Merchant al confirmar). */
export const MIN_ACEPTAR = [15, 25, 40] as const;
/* Lo más que se puede quedar por debajo de lo que calcula la cocina (decisión del 31 dic): prometer mucho menos deja al cliente esperando con una hora pasada. */
export const MENOS_MAX = 30;
/* Lo que el panel enseña antes de aceptar: los tiempos que caben y cuánto falta, en minutos, para la hora que ya se calculó. */
export type EnCuanto = { falta: number; min: number[] };
/* El que sale marcado: el más cercano a lo que falta (a la par, el más largo). Si faltan más de 45 minutos, 0: se acepta con la hora ya calculada, para no prometer de menos sin que nadie lo haya escogido. */
export const marcadoDe = (x: EnCuanto): number => (!x.min.length || x.falta > 45 ? 0 : x.min.reduce((a, b) => (Math.abs(b - x.falta) <= Math.abs(a - x.falta) ? b : a)));
/* Lo que el panel enseña de un pedido al que se le pueden pedir más minutos (null = no se puede: por aceptar, listo, en camino, un encargo). */
export type MasMin = { extra: number; tope: number; hora: string /* la que ve el cliente ahora */; entrega: boolean; drive: "pedido" | "pidiendo" | null /* el viaje de DoorDash: ya lo aceptó, o se está pidiendo todavía */ };
