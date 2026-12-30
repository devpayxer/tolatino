/* C-8a y C-8b · Catering, chef, barra sin alcohol y camión para un evento: lo que comparten el servidor y las pantallas. Aquí no se decide ningún monto: los calcula la base
   (packages/db/migrations/1480_catering_base.sql). Plan: docs/diseno/plan/comida-parte-3.md. */
export type Bi = { es: string; en: string };
export const CLASES = ["catering", "chef", "barra", "camion"] as const;
export type Clase = (typeof CLASES)[number];
export const esClase = (x: unknown): x is Clase => typeof x === "string" && (CLASES as readonly string[]).includes(x);
export const CLASE_NOMBRE: Record<Clase, Bi> = {
  catering: { es: "Catering", en: "Catering" }, chef: { es: "Chef para tu evento", en: "Chef for your event" },
  barra: { es: "Barra sin alcohol", en: "Alcohol-free bar" }, camion: { es: "Camión de comida", en: "Food truck" },
};
export const MODOS = ["bandeja", "buffet", "servicio"] as const;
export type Modo = (typeof MODOS)[number];
export const MODO_NOMBRE: Record<Modo, Bi> = { bandeja: { es: "Bandejas", en: "Trays" }, buffet: { es: "Buffet", en: "Buffet" }, servicio: { es: "Servicio en la mesa", en: "Table service" } };
export const ALERGENOS = ["leche", "huevo", "pescado", "mariscos", "nueces", "mani", "trigo", "soya", "sesamo"] as const;
export const POR = ["persona", "bandeja", "hora", "fijo"] as const;
export type Por = (typeof POR)[number];
export type Resto = "sin" | "por_cobrar" | "fallo" | "pagado" | "cerrado";
export type Linea = { l: Bi; q: number; unit: number; cents: number; por: Por; alcanza?: number; item?: number };
export type Propuesta = { id: string; v: number; kind: "quote" | "alt" | "change"; ymd: string; m: number; dur: number; p: number; lineas: Linea[]; incluye: Bi; nota: string | null; sub: number; tasa: number; tax: number; total: number;
  pct: number; dep: number; plazoDias: number; plazo: string; vence: string; estado: "accepted" | "superseded" | "closed" | "expired" | "sent"; hoyPaga: number };
export const NUM_CAT = /^EP-\d{1,10}$/;

/* C13 · ¿Alcanza? Solo con lo que viene en bandejas y dice para cuántos. null: no se puede saber. No bloquea: se les dice a los dos. */
export function alcanza(L: Pick<Linea, "q" | "por" | "alcanza">[], personas: number): { para: number; falta: number } | null {
  if (L.some((x) => x.por === "persona" && x.q >= personas)) return null; // hay un menú para cada persona: las bandejas son aparte
  const B = L.filter((x) => x.alcanza);
  if (!B.length) return null;
  const para = B.reduce((n, x) => n + x.q * x.alcanza!, 0);
  return { para, falta: Math.max(0, personas - para) };
}
