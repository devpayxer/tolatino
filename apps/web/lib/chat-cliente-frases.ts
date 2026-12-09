/* 9w-con (parte 3) · Las frases rápidas del cliente a su repartidor (pantallas 46-47) y la regla del texto libre. Sin imports: las usan el servidor (lib/chat-cliente.ts)
   y las pantallas del cliente y del repartidor. Cuatro llaves `c_*` (la base solo deja esas y «texto»; migración 0313). */
export type BiC = { es: string; en: string };
export const FRASES_CLIENTE: Record<"c_salgo" | "c_puerta" | "c_timbre" | "c_llama", BiC> = {
  c_salgo: { es: "Ya salgo.", en: "Coming out now." },
  c_puerta: { es: "Déjalo en la puerta, gracias.", en: "Leave it at the door, thanks." },
  c_timbre: { es: "El timbre no sirve, toca la puerta.", en: "The bell doesn't work, please knock." },
  c_llama: { es: "Avísame cuando llegues.", en: "Let me know when you arrive." },
};
export const CHAT_CLIENTE_MAX = 160;
/* Un texto libre corto: hasta 160 letras, sin teléfonos, correos ni enlaces (que nadie cambie el número por aquí). */
export const textoClienteLimpio = (t: string): string | null => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim().slice(0, CHAT_CLIENTE_MAX);
  if (s.length < 2) return null;
  if ((s.match(/\d/g) ?? []).length >= 7 || /@|https?:|www\.|\.com\b/i.test(s)) return null;
  return s;
};
