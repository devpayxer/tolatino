/* 24 dic (Va-1f; venta-autos-completa.md §5 «Por estado, siempre dato», DG; D9) · Lo que el estado pide a quien vende carros, leído de dealer_rules (1051) por dealer_regla(). ÚNICO lugar que
   interpreta la tasa. Sin regla vigente = no se sabe: no sale ningún pago, y nunca se usa la de otro estado. */
export type TemaDealer = "doc_fee" | "max_rate" | "car_tax";
export type ReglaDealer = { mode: "cap" | "none"; num: number | null; alt: number | null; years: number | null; asOf: string; source: string };

/* La tasa máxima (en puntos base) para un carro de ese año. null = no se sabe. Sin año, la más baja. */
export function tasaMax(r: ReglaDealer | null, anioCarro: number | null, hoy: number): number | null {
  if (!r) return null;
  if (r.mode === "none") return Number.MAX_SAFE_INTEGER;
  if (r.num == null || r.alt == null || r.years == null) return null;
  return anioCarro == null ? Math.min(r.num, r.alt) : hoy - anioCarro <= r.years ? r.num : r.alt;
}
