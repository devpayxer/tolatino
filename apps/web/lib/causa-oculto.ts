/* S-46 (decisión IS) · Con qué motivo oculta algo el equipo: 'seguridad' (seguridad o posible estafa) u 'otra' (fotos, datos incompletos, repetido…). Lo elige siempre una
   persona; no viene nada marcado y el servidor no oculta sin él. Se guarda en hidden_cause (0992), que la base vacía al volver a mostrarse. Nulo = de antes, o solo en pausa. Puro: lo usan las pantallas
   y las acciones. Guardián ocultarConMotivo. */
export type CausaOculto = "seguridad" | "otra";
export const causaOculto = (x: unknown): CausaOculto | null => (x === "seguridad" || x === "otra" ? x : null);
type EF = (es: string, en: string) => string;
export const FALTA_CAUSA = (E2: EF) => E2("Elige si es por seguridad o por otra cosa.", "Pick whether it is for safety or for another reason.");
export const elegirCausa = (E2: EF) => ({ label: E2("¿ES POR SEGURIDAD?", "IS IT FOR SAFETY?"), items: [
  { k: "seguridad", l: E2("Seguridad o posible estafa", "Safety or possible scam") },
  { k: "otra", l: E2("Otra cosa: fotos, datos, repetido", "Something else: photos, details, duplicate") }] });
