/* 24 dic (KG + JP, pieza 6a) · Por qué un mes de un plan espera al equipo, en palabras (plan_months.motivo). Sin importaciones: la usan el servidor, la cola «plan» y «Planes por convertir». */
type Bi = { es: string; en: string };
export const MOTIVO_MES: Record<string, Bi> = {
  dos_visitas: { es: "Hay dos visitas en el mes", en: "There are two visits in the month" },
  dos_pagos: { es: "El mes tiene dos pagos", en: "The month has two payments" },
  visita_sin_marcar: { es: "La visita pasó y nadie marcó si se dio", en: "The visit passed and nobody marked whether it happened" },
  nadie_sin_reponer: { es: "«No había nadie» y no se repuso", en: "“Nobody was home” and it was not made up" },
  sin_cobrar: { es: "La visita se dio y no se pudo cobrar", en: "The visit happened and could not be charged" },
  cobro_sin_aplicar: { es: "Se cobró, pero el cobro no se aplicó a su mes", en: "It was charged, but the charge was not applied to its month" },
  cobro_en_camino: { es: "El cobro va en camino", en: "The charge is on its way" },
  devolucion_en_camino: { es: "Devolución en camino con la visita en pie", en: "Refund on its way with the visit still standing" },
  devolucion_fallida: { es: "La devolución falló", en: "The refund failed" },
  disputa: { es: "El banco tiene una disputa de ese cobro", en: "The bank has a dispute on that charge" },
  devuelto_con_visita: { es: "Se devolvió y la visita sigue en pie", en: "It was refunded and the visit still stands" },
  pagado_sin_visita: { es: "Pagado y sin visita", en: "Paid with no visit" },
  cancelado_con_visita: { es: "Plan cancelado con una visita en pie", en: "Cancelled plan with a visit still standing" },
  pausa_con_visita: { es: "Plan en pausa con una visita en pie", en: "Paused plan with a visit still standing" },
  dada_sin_cobro: { es: "La visita se dio y no tiene cobro", en: "The visit happened and has no charge" },
  dada_por_cobrar: { es: "La visita se dio y está por cobrar", en: "The visit happened and is still to be charged" },
  por_venir: { es: "Visita por venir, por cobrar", en: "Upcoming visit, still to be charged" },
  por_venir_sin_cobro: { es: "Visita por venir, sin día de cobro", en: "Upcoming visit, with no charge date" },
  pagado: { es: "Pagado", en: "Paid" }, credito: { es: "Pagado con lo de otro mes", en: "Paid with another month's payment" }, credito_movido: { es: "Su pago pasó a otro mes", en: "Its payment moved to another month" },
  devuelto: { es: "Devuelto", en: "Refunded" }, sin_visita: { es: "Sin visita ni cobro", en: "No visit and no charge" }, equipo: { es: "Lo decidió el equipo", en: "Decided by the team" },
};
export const motivoMes = (m: string): Bi => MOTIVO_MES[m] ?? { es: "Hay algo por revisar", en: "Something needs a review" };
export const ESTADO_FILA: Record<string, Bi> = {
  open: { es: "Por cobrar", en: "To charge" }, paid: { es: "Pagado", en: "Paid" }, skipped: { es: "Sin cobro", en: "No charge" }, moved: { es: "Pasó a otro mes", en: "Moved to another month" },
  refunded: { es: "Devuelto", en: "Refunded" }, review: { es: "A revisión", en: "To review" },
};
/* En la lista, corto: en el teléfono la fila tiene que dejar ver el monto y el motivo. */
export const mesCorto = (ymd: string, en: boolean) => new Date(`${ymd.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { month: "short", timeZone: "UTC" });
export const mesLargo = (ymd: string, en: boolean) => new Date(`${ymd.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { month: "long", year: "numeric", timeZone: "UTC" });
