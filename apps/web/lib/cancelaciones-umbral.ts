/* BZ (fundador, 12 dic) · El umbral de la tasa de cancelaciones del negocio (pedidos ya aceptados que el propio negocio cancela, 30 días; la deriva la base:
   tasa_cancelacion_negocio, 0433). UNA sola definición, sin «server-only»: el Super Admin (la lista «Cancelaciones» y el 360° › Operación) la pinta en rojo
   desde CX_ROJO_PCT y el aviso del panel del negocio sale con la misma cuenta. No se pausa nada: es solo un aviso (y la marca roja para el equipo).
   El aviso del negocio pide además CX_AVISO_MIN cancelados: un solo pedido cancelado en un negocio de poco volumen (1 de 20 = 5 %) no avisa a nadie. */
export const CX_ROJO_PCT = 3;
export const CX_AVISO_MIN = 2;
/* ¿La tasa está en rojo en el Super Admin? */
export const cxEnRojo = (tasa: number): boolean => tasa >= CX_ROJO_PCT;
/* ¿Se le avisa al negocio en su panel? Tasa en rojo Y al menos CX_AVISO_MIN cancelados. */
export const cxAvisa = (x: { tasa: number; cancelados: number }): boolean => cxEnRojo(x.tasa) && x.cancelados >= CX_AVISO_MIN;
export type AvisoCx = { aceptados: number; cancelados: number; tasa: number };
