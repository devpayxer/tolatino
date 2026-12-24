/* DO-3 · Doctores: cuándo volver (lib/salud-proxima.ts). Lo que comparten el panel y el servidor. */
export const VUELVE = [["2s", "En 2 semanas", "In 2 weeks", "14 days"], ["1m", "En 1 mes", "In 1 month", "1 month"], ["3m", "En 3 meses", "In 3 months", "3 months"], ["6m", "En 6 meses", "In 6 months", "6 months"], ["12m", "En 1 año", "In 1 year", "1 year"]] as const;
export type ProximaPanel = { fecha: string | null; puede: boolean };
export type ProximaCliente = { fecha: string; ya: boolean; aviso: boolean }; // ya: la app ya deja pedir ese día; aviso: todavía le vamos a avisar
