/* S-46 (decisión IS) · Con qué motivo oculta algo el equipo: 'seguridad' (seguridad o posible estafa) u 'otra' (fotos, datos incompletos, repetido…). Lo elige siempre una
   persona; no viene nada marcado y el servidor no oculta sin él. Se guarda en hidden_cause (0992), que la base vacía al volver a mostrarse. Nulo = de antes, o solo en pausa. Puro: lo usan las pantallas
   y las acciones. Guardián ocultarConMotivo. */
export type CausaOculto = "seguridad" | "otra";
export const causaOculto = (x: unknown): CausaOculto | null => (x === "seguridad" || x === "otra" ? x : null);
type EF = (es: string, en: string) => string;
export const FALTA_CAUSA = (E2: EF) => E2("Elige si es por seguridad o por otra cosa.", "Pick whether it is for safety or for another reason.");
/* Quién lee lo que escribió el equipo: por seguridad, nadie fuera (el negocio lee una frase fija, lib/motivo-seguridad.ts); por otra cosa, el dueño en su panel. */
export const FIJO = (E2: EF) => E2("El negocio lee un aviso fijo; tu motivo queda interno.", "The business reads a fixed notice; your reason stays internal.");
export const quienLoLee = (E2: EF, k: CausaOculto | null) => (k === "seguridad" ? FIJO(E2) : E2("El dueño ve el motivo en su panel.", "The owner sees the reason in their panel."));
export const elegirCausa = (E2: EF) => ({ label: E2("¿ES POR SEGURIDAD?", "IS IT FOR SAFETY?"), items: [
  { k: "seguridad", l: E2("Seguridad o posible estafa", "Safety or possible scam") },
  { k: "otra", l: E2("Otra cosa: fotos, datos, repetido", "Something else: photos, details, duplicate") }] });
